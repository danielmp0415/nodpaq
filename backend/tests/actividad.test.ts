import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { limpiarActividad, resumirNavegador } from "../src/core/auth/actividad.js";
import { auth, cookieDe, crearEmpresa, crearUsuario } from "./helpers.js";

const app = createApp();
const CHROME_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
type Actividad = { tipo: string; en: string; navegador: string }[];
const actividad = async (token: string) => (await request(app).get("/perfil/actividad").set(auth(token))).body as Actividad;

describe("actividad de la cuenta", () => {
  it("un login fallido y uno correcto quedan con el navegador resumido, sin IP; cada uno ve solo la suya", async () => {
    const { token } = await crearEmpresa(app, { email: "act@ozama.do" });
    const login = (password: string) => request(app).post("/auth/login").set("User-Agent", CHROME_MAC).send({ email: "act@ozama.do", password });
    expect((await login("mala")).status).toBe(401);
    await vi.waitFor(async () => expect(await prisma.actividadCuenta.count()).toBe(1)); // el fallido se guarda sin esperar (tiempo de respuesta parejo)
    expect((await login("secreta123")).status).toBe(200);
    const filas = await actividad(token);
    expect(filas.map((f) => f.tipo)).toEqual(["LOGIN", "LOGIN_FALLIDO"]);
    expect(filas[0]).toEqual({ tipo: "LOGIN", en: expect.any(String) as string, navegador: "Chrome · macOS" });
    expect(Object.keys(filas[0])).not.toContain("ip");
    const otro = await crearUsuario("ADMIN_PLATAFORMA");
    expect(await actividad(otro.token)).toEqual([]);
  });

  it("cambiar la clave y la verificación en dos pasos queda registrado", async () => {
    const { token } = await crearEmpresa(app);
    await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: "secreta123" });
    await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: false, password: "secreta123" });
    const r = await request(app).patch("/perfil/password").set(auth(token)).send({ actual: "secreta123", nueva: "nuevaclave123" });
    expect((await actividad(cookieDe(r, "sesion"))).map((f) => f.tipo)).toEqual(["CLAVE_CAMBIADA", "DOS_PASOS_DESACTIVADO", "DOS_PASOS_ACTIVADO"]);
  });

  it("solo las últimas 20; el job borra lo de más de 90 días", async () => {
    const { token } = await crearEmpresa(app);
    const { id } = await prisma.usuarioCliente.findFirstOrThrow({ orderBy: { id: "desc" } });
    const ahora = new Date();
    await prisma.actividadCuenta.createMany({ data: Array.from({ length: 25 }, (_, i) => ({ tabla: "cliente", usuarioId: id, tipo: "LOGIN", en: new Date(ahora.getTime() - i * 86_400_000 * 4), navegador: "Otro" })) });
    expect(await actividad(token)).toHaveLength(20);
    await limpiarActividad(ahora);
    expect(await prisma.actividadCuenta.count()).toBe(23); // 0..88 días
  });

  it("resume el navegador sin guardar la cadena entera", () => {
    expect(resumirNavegador(CHROME_MAC)).toBe("Chrome · macOS");
    expect(resumirNavegador("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).toBe("Safari · iOS");
    expect(resumirNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Edge · Windows");
    expect(resumirNavegador("Mozilla/5.0 (Linux; Android 14) Gecko/20100101 Firefox/133.0")).toBe("Firefox · Android");
    expect(resumirNavegador(undefined)).toBe("Desconocido");
  });
});

describe("POST /perfil/sesiones/cerrar-otras", () => {
  it("pide la contraseña: sin ella o mala no cierra nada", async () => {
    const { token } = await crearEmpresa(app);
    expect((await request(app).post("/perfil/sesiones/cerrar-otras").set(auth(token)).send({})).status).toBe(400);
    expect((await request(app).post("/perfil/sesiones/cerrar-otras").set(auth(token)).send({ password: "mala" })).status).toBe(401);
    expect((await request(app).get("/perfil").set(auth(token))).status).toBe(200);
  });

  it("el token viejo da 401, la cookie de la respuesta sigue sirviendo y queda en la actividad", async () => {
    const { token } = await crearEmpresa(app);
    const r = await request(app).post("/perfil/sesiones/cerrar-otras").set(auth(token)).send({ password: "secreta123" });
    expect(r.status).toBe(204);
    expect((await request(app).get("/perfil").set(auth(token))).status).toBe(401);
    const nuevo = cookieDe(r, "sesion");
    expect((await request(app).get("/perfil").set(auth(nuevo))).status).toBe(200);
    expect((await actividad(nuevo)).map((f) => f.tipo)).toEqual(["SESIONES_CERRADAS"]);
  });
});
