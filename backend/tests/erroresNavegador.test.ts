import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { prisma } from "../src/db.js";
import { limpiar, limpiarErroresNavegador, sinEnlaces } from "../src/http/erroresNavegador.js";
import { auth, conCookie, crearUsuario, datosEmpresa } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
let log: MockInstance<typeof console.error>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  config.alertasCorreo = false;
  vi.restoreAllMocks();
});

const reporte = { tipo: "render", mensaje: "Cannot read properties of undefined (reading 'lat')", stack: "TypeError: x\n    at Mapa (/assets/index-a1b2.js:1:2345)", ruta: "/empresa/pedidos/7" };
const enviar = (cuerpo: object, cabeceras: Record<string, string> = {}) =>
  request(app).post("/errores-cliente").set({ "X-Forwarded-For": "10.9.9.9", ...cabeceras }).send(cuerpo);
const lineas = () => log.mock.calls.map(([l]) => JSON.parse(String(l)) as Record<string, unknown>);

describe("POST /errores-cliente", () => {
  it("sin sesión: 204 y una línea de error con origen navegador, sin alerta por correo", async () => {
    config.alertasCorreo = true;
    await crearUsuario("ADMIN_PLATAFORMA");
    expect((await enviar(reporte)).status).toBe(204);
    expect(lineas()).toEqual([expect.objectContaining({
      nivel: "error", mensaje: "Error en el navegador", origen: "navegador", tipo: "render",
      error: reporte.mensaje, stack: reporte.stack, ruta: "/empresa/pedidos/7",
    })]);
    expect(lineas()[0].cuenta).toBeUndefined();
    await new Promise((r) => setTimeout(r, 50));
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("con la cookie de sesión dice de qué cuenta es", async () => {
    const registro = await request(app).post("/auth/registro/empresa").send(datosEmpresa()).expect(201);
    await enviar(reporte, conCookie(registro)).expect(204);
    expect(lineas()[0].cuenta).toMatch(/^cliente:\d+$/);
  });

  it("en el mensaje tapa los enlaces (no en el stack, que los necesita para traducirse)", async () => {
    await enviar({ ...reporte, mensaje: "Error: entra a https://soporte-falso.com o www.malo.do", stack: "at x (https://app.do/assets/index-a1.js:1:2)" }).expect(204);
    expect(lineas()[0]).toMatchObject({ error: "Error: entra a [enlace] o [enlace]", stack: "at x (https://app.do/assets/index-a1.js:1:2)" });
    expect(sinEnlaces("ruta /empresa/pedidos y v1.2")).toBe("ruta /empresa/pedidos y v1.2");
  });

  it("tapa correos y números largos en el mensaje y el stack", async () => {
    await enviar({ ...reporte, mensaje: "No se encontró ana.perez@correo.do con cédula 00112345678", stack: "tarjeta 4111111111111111" }).expect(204);
    expect(lineas()[0]).toMatchObject({ error: "No se encontró [correo] con cédula [número]", stack: "tarjeta [número]" });
    expect(limpiar("pedido 123456 a las 10:30")).toBe("pedido 123456 a las 10:30"); // los ids y horas se quedan
  });

  it("rechaza lo que no cumple: tipo, campos de más, ruta con «?» o mensaje largo → 400; más de 8 KB → 413", async () => {
    for (const malo of [{ ...reporte, tipo: "otro" }, { ...reporte, extra: 1 }, { ...reporte, ruta: "/x?token=1" }, { ...reporte, mensaje: "x".repeat(501) }]) {
      expect((await enviar(malo)).status).toBe(400);
    }
    expect((await enviar({ ...reporte, stack: "x".repeat(9000) })).status).toBe(413);
    expect(lineas().filter((l) => l.origen === "navegador")).toEqual([]);
  });

  it("como mucho 10 por minuto por IP: el 11.º → 429", async () => {
    for (let i = 0; i < 10; i++) await enviar(reporte).expect(204);
    expect((await enviar(reporte)).status).toBe(429);
  });
});

describe("errores guardados para el admin", () => {
  it("se guardan ya limpios y sin IP; GET /errores-cliente los da al admin de plataforma, el más nuevo primero", async () => {
    const registro = await request(app).post("/auth/registro/empresa").send(datosEmpresa()).expect(201);
    await enviar({ ...reporte, mensaje: "falló con ana@correo.do" }).expect(204);
    await enviar({ ...reporte, tipo: "promesa", ruta: "/login" }, conCookie(registro)).expect(204);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    const r = await request(app).get("/errores-cliente").set(auth(ap.token)).expect(200);
    const filas = r.body as { tipo: string; mensaje: string; ruta: string; cuenta: string | null; stack: string | null }[];
    expect(filas.map((f) => [f.tipo, f.ruta])).toEqual([["promesa", "/login"], ["render", "/empresa/pedidos/7"]]);
    expect(filas[0].cuenta).toMatch(/^cliente:\d+$/);
    expect(filas[1]).toMatchObject({ mensaje: "falló con [correo]", cuenta: null, stack: reporte.stack });
    expect(Object.keys(filas[0])).not.toContain("ip");
  });

  it("solo el admin de plataforma los lee", async () => {
    const registro = await request(app).post("/auth/registro/empresa").send(datosEmpresa()).expect(201);
    expect((await request(app).get("/errores-cliente").set(conCookie(registro))).status).toBe(403);
    expect((await request(app).get("/errores-cliente")).status).toBe(401);
  });

  it("el job borra los de más de 30 días", async () => {
    const ahora = new Date();
    await prisma.errorNavegador.createMany({ data: [
      { tipo: "error", mensaje: "viejo", ruta: "/", fecha: new Date(ahora.getTime() - 31 * 86_400_000) },
      { tipo: "error", mensaje: "nuevo", ruta: "/", fecha: new Date(ahora.getTime() - 29 * 86_400_000) },
    ] });
    await limpiarErroresNavegador(ahora);
    expect((await prisma.errorNavegador.findMany()).map((e) => e.mensaje)).toEqual(["nuevo"]);
  });
});
