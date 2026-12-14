import jwt from "jsonwebtoken";
import request, { type Response } from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, conCookie, cookieDe, crearEmpresa, crearUsuario, datosEmpresa, datosTransportista, setCookieDe } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const app = createApp();
const PASS = "secreta123";
const HORAS_8 = 8 * 60 * 60;
const login = (email: string) => request(app).post("/auth/login").send({ email, password: PASS });
const perfil = () => request(app).get("/perfil");
const urlOriginal = config.frontendUrl;

beforeEach(() => void vi.mocked(enviarCorreo).mockReset().mockResolvedValue(undefined));
afterEach(() => { config.frontendUrl = urlOriginal; vi.restoreAllMocks(); });

async function empresa() {
  const d = datosEmpresa();
  await crearEmpresa(app, d);
  return d;
}
async function conDosPasos() {
  const d = datosEmpresa();
  const { token } = await crearEmpresa(app, d);
  await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: PASS });
  return d.email;
}
async function verificar(email: string, recordar: boolean): Promise<Response> {
  const { desafio } = (await login(email)).body as { desafio: string };
  const codigo = vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/\d{6}/)![0];
  return request(app).post("/auth/verificar-codigo").send({ desafio, codigo, recordar });
}

describe("cookie de sesión", () => {
  it("es HttpOnly, SameSite=Strict, Path=/ y vence con el JWT; sin Secure en http", async () => {
    config.frontendUrl = "http://localhost:8080";
    const r = await login((await empresa()).email);
    const cookie = setCookieDe(r, "sesion");
    expect(cookie).toMatch(/^sesion_8080=/); // las cookies no separan puertos: sin él, desarrollo y producción local se pisarían
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/;");
    expect(cookie).toContain(`Max-Age=${HORAS_8};`);
    expect(cookie).not.toContain("Secure");
    expect(cookie).not.toContain("Domain");
    const { iat, exp } = jwt.decode(cookieDe(r, "sesion")) as { iat: number; exp: number };
    expect(exp - iat).toBe(HORAS_8);
  });

  it("lleva Secure cuando FRONTEND_URL es https, también al borrarla", async () => {
    config.frontendUrl = "https://carga.example.do";
    expect(setCookieDe(await login((await empresa()).email), "sesion")).toMatch(/^sesion=.*Secure/);
    expect(setCookieDe(await request(app).post("/auth/logout"), "sesion")).toMatch(/^sesion=;.*Secure/);
  });

  it("login, los dos registros y el 2FA la envían y no devuelven el token en el JSON", async () => {
    const d = datosEmpresa();
    const respuestas = [
      await request(app).post("/auth/registro/empresa").send(d),
      await request(app).post("/auth/registro/transportista").send(datosTransportista()),
      await login(d.email),
      await verificar(await conDosPasos(), false),
    ];
    for (const r of respuestas) {
      expect(r.body).toEqual({ rol: expect.any(String) as string });
      expect((await perfil().set(conCookie(r))).status).toBe(200);
    }
  });

  it("un login fallido o que pide código no da cookie de sesión", async () => {
    const { email } = await empresa();
    const malo = await request(app).post("/auth/login").send({ email, password: "otra-clave" });
    expect(malo.headers["set-cookie"]).toBeUndefined();
    expect((await login(await conDosPasos())).headers["set-cookie"]).toBeUndefined();
  });

  it("se acepta la cookie o el Bearer; si llegan los dos manda el Bearer", async () => {
    const { email } = await empresa();
    const r = await login(email);
    const { token } = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await perfil().set(conCookie(r))).body).toMatchObject({ email });
    expect((await perfil().set(auth(token))).body).toMatchObject({ rol: "ADMIN_PLATAFORMA" });
    expect((await perfil().set(conCookie(r)).set(auth(token))).body).toMatchObject({ rol: "ADMIN_PLATAFORMA" });
    expect((await perfil().set(conCookie(r)).set(auth("falso"))).status).toBe(401);
  });

  it("alterada, vencida o revocada → 401", async () => {
    const r = await login((await empresa()).email);
    const nombre = setCookieDe(r, "sesion")!.split("=")[0];
    const token = cookieDe(r, "sesion");
    const con = (valor: string) => perfil().set("Cookie", `${nombre}=${valor}`);
    const [cabecera, , firma] = token.split(".");
    const datos = jwt.decode(token) as Record<string, unknown>;
    const otroRol = Buffer.from(JSON.stringify({ ...datos, rol: "ADMIN_PLATAFORMA" })).toString("base64url");
    expect((await con(token)).status).toBe(200);
    expect((await con(`${cabecera}.${otroRol}.${firma}`)).status).toBe(401);
    expect((await con(jwt.sign({ ...datos, exp: Math.floor(Date.now() / 1000) - 1 }, config.jwtSecret))).status).toBe(401);
    expect((await con("")).status).toBe(401);
    await prisma.usuarioCliente.updateMany({ data: { versionSesion: { increment: 1 } } });
    expect((await con(token)).status).toBe(401);
  });

  it("cambiar la clave renueva la cookie: la vieja muere y la nueva sirve", async () => {
    const r = await login((await empresa()).email);
    const c = await request(app).patch("/perfil/password").set(conCookie(r)).send({ actual: PASS, nueva: "nuevaclave123" });
    expect(c.status).toBe(204);
    expect((await perfil().set(conCookie(r))).status).toBe(401);
    expect((await perfil().set(conCookie(c))).status).toBe(200);
  });
});

describe("POST /auth/logout", () => {
  it("borra solo la cookie de sesión y no cierra las sesiones de otros dispositivos", async () => {
    const { email } = await empresa();
    const otro = await login(email);
    const r = await request(app).post("/auth/logout").set(conCookie(await login(email)));
    expect(r.status).toBe(204);
    expect(setCookieDe(r, "sesion")).toMatch(/^sesion\w*=; Path=\/; Expires=Thu, 01 Jan 1970.*HttpOnly; SameSite=Strict$/);
    expect(setCookieDe(r, "dispositivo")).toBeUndefined();
    expect((await perfil().set(conCookie(otro))).status).toBe(200);
  });

  it("funciona con el token vencido, alterado o sin cookie", async () => {
    for (const cookie of ["sesion_5173=basura", ""]) {
      const r = await request(app).post("/auth/logout").set("Cookie", cookie);
      expect(r.status).toBe(204);
      expect(setCookieDe(r, "sesion")).toBeDefined();
    }
  });
});

describe("cookie del dispositivo recordado", () => {
  it("dura 30 días, es HttpOnly, no sale en el JSON y evita el código en el siguiente login", async () => {
    const email = await conDosPasos();
    const v = await verificar(email, true);
    expect(v.body).toEqual({ rol: "ADMIN_CLIENTE" });
    expect(setCookieDe(v, "dispositivo")).toMatch(/Max-Age=2592000;.*HttpOnly; SameSite=Strict/);
    expect((await login(email).set(conCookie(v))).body).toEqual({ rol: "ADMIN_CLIENTE" });
    expect((await login(email)).body).toMatchObject({ requiereCodigo: true });
  });

  it("sin marcar «recordar» no se envía", async () => {
    expect(setCookieDe(await verificar(await conDosPasos(), false), "dispositivo")).toBeUndefined();
  });
});

describe("CORS y logs", () => {
  it("permite credenciales solo para el origen del frontend", async () => {
    const r = await request(app).options("/auth/login").set("Origin", "https://otro-sitio.example").set("Access-Control-Request-Method", "POST");
    expect(r.headers["access-control-allow-origin"]).toBe(config.frontendUrl);
    expect(r.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("ni las cookies ni los tokens aparecen en los logs", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const v = await verificar(await conDosPasos(), true);
    await perfil().set(conCookie(v));
    vi.spyOn(prisma.usuarioCliente, "findUniqueOrThrow").mockRejectedValue(new Error("BD caída"));
    expect((await perfil().set(conCookie(v))).status).toBe(500);
    await vi.waitFor(() => expect(JSON.stringify(log.mock.calls)).toContain("500"));
    const escrito = JSON.stringify([log.mock.calls, error.mock.calls]);
    expect(escrito).not.toContain(cookieDe(v, "sesion"));
    expect(escrito).not.toContain(cookieDe(v, "dispositivo"));
  });
});
