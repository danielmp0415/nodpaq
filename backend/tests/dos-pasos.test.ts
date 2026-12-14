import request, { type Response } from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, conCookie, cookieDe, crearEmpresa } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const app = createApp();
const PASS = "secreta123";
type Cuerpo = { desafio: string; requiereCodigo?: boolean };
const cuerpo = (r: { body: unknown }) => r.body as Cuerpo;
const codigoEnviado = () => vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/\d{6}/)![0];
// `recordado`: la respuesta que dio la cookie del dispositivo.
const login = (email: string, recordado?: Response, password = PASS) =>
  request(app).post("/auth/login").set(recordado ? conCookie(recordado) : {}).send({ email, password });
const verificar = (desafio: string, codigo: string, recordar?: boolean) =>
  request(app).post("/auth/verificar-codigo").send({ desafio, codigo, recordar });
const dosPasos = (token: string, activo: boolean, password = PASS) =>
  request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo, password });
const vencer = (proposito: string) =>
  prisma.codigo.updateMany({ where: { proposito }, data: { fechaExpiracion: new Date(Date.now() - 1000) } });

const envejecer = () => prisma.codigo.updateMany({ data: { creadoEn: new Date(Date.now() - 11 * 60_000) } });

async function conDosPasos(email: string) {
  const { token } = await crearEmpresa(app, { email });
  await dosPasos(token, true);
  return token;
}
async function desafio(email: string): Promise<string> {
  return cuerpo(await login(email)).desafio;
}
async function dispositivoDe(email: string): Promise<Response> {
  const d = await desafio(email);
  return verificar(d, codigoEnviado(), true);
}

beforeEach(() => {
  vi.mocked(enviarCorreo).mockReset();
  vi.mocked(enviarCorreo).mockResolvedValue(undefined);
});

describe("verificación en dos pasos", () => {
  it("activar pide la clave; el siguiente login exige el código del correo", async () => {
    const { token } = await crearEmpresa(app, { email: "a@ozama.do" });
    expect((await dosPasos(token, true, "mala")).status).toBe(401);
    expect((await dosPasos(token, true)).status).toBe(204);
    const l = await login("a@ozama.do");
    const { desafio: d0 } = cuerpo(l);
    expect(l.body).toEqual({ requiereCodigo: true, desafio: expect.any(String) as string });
    expect(vi.mocked(enviarCorreo).mock.lastCall![0].para).toBe("a@ozama.do");
    expect((await dosPasos(d0, false)).status).toBe(401); // el desafío no es una sesión
    const v = await verificar(d0, codigoEnviado());
    expect(v.body).toEqual({ rol: "ADMIN_CLIENTE" });
    const fila = await prisma.codigo.findFirstOrThrow();
    expect(fila.codigoHash).not.toBe(codigoEnviado());
  });

  it("el código sirve una sola vez", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const c = codigoEnviado();
    expect((await verificar(d, c)).status).toBe(200);
    const otra = await verificar(d, c);
    expect(otra.status).toBe(401);
    expect(otra.body).toEqual({ error: "Código inválido o vencido" });
  });

  it("5 códigos erróneos invalidan el código aunque luego llegue el correcto", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const bueno = codigoEnviado();
    const malo = bueno === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect((await verificar(d, malo)).status).toBe(401);
    expect((await verificar(d, bueno)).status).toBe(401);
  });

  it("intentos en paralelo no se saltan el límite de 5", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const bueno = codigoEnviado();
    const malo = bueno === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 10 }, () => verificar(d, malo)));
    expect((await prisma.codigo.findFirstOrThrow()).intentos).toBe(5);
    expect((await verificar(d, bueno)).status).toBe(401);
  });

  it("máximo 3 códigos por 10 minutos: login y reenviar responden 429 sin enviar correo", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const reenviar = () => request(app).post("/auth/reenviar-codigo").send({ desafio: d });
    expect((await reenviar()).status).toBe(204);
    expect((await reenviar()).status).toBe(204);
    const r = await reenviar();
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ error: "Espera unos minutos antes de pedir otro código" });
    expect((await login("a@ozama.do")).status).toBe(429);
    expect(enviarCorreo).toHaveBeenCalledTimes(3);
    await envejecer();
    expect((await reenviar()).status).toBe(204);
  });

  it("reenviar en paralelo respeta el tope y deja un solo código activo", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const rs = await Promise.all(Array.from({ length: 6 }, () => request(app).post("/auth/reenviar-codigo").send({ desafio: d })));
    expect(rs.filter((r) => r.status === 204).length).toBeLessThanOrEqual(2); // el login ya emitió 1 de 3
    expect(await prisma.codigo.count({ where: { proposito: "LOGIN_2FA" } })).toBeLessThanOrEqual(3);
    expect(await prisma.codigo.count({ where: { proposito: "LOGIN_2FA", fechaUso: null } })).toBe(1);
  });

  it("restablecer la clave invalida los códigos de login pendientes", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const codigo = codigoEnviado();
    await request(app).post("/auth/recuperar").send({ email: "a@ozama.do" });
    const link = vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/https?:\S+/)![0];
    await request(app).post("/auth/restablecer").send({ token: new URL(link).searchParams.get("token"), password: "nueva12345" });
    expect((await verificar(d, codigo)).status).toBe(401);
  });

  it("código vencido → 401", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    await vencer("LOGIN_2FA");
    expect((await verificar(d, codigoEnviado())).status).toBe(401);
  });

  it("desafío inválido o con forma incorrecta → 401 / 400", async () => {
    expect((await verificar("basura", "123456")).status).toBe(401);
    const { token } = await crearEmpresa(app, { email: "a@ozama.do" });
    expect((await verificar(token, "123456")).status).toBe(401); // una sesión no es un desafío
    await dosPasos(token, true);
    expect((await verificar(await desafio("a@ozama.do"), "abc")).status).toBe(400);
  });

  it("reenviar-codigo manda un código nuevo y el anterior deja de servir", async () => {
    await conDosPasos("a@ozama.do");
    const d = await desafio("a@ozama.do");
    const viejo = codigoEnviado();
    let nuevo = viejo;
    while (nuevo === viejo) {
      expect((await request(app).post("/auth/reenviar-codigo").send({ desafio: d })).status).toBe(204);
      nuevo = codigoEnviado();
    }
    expect((await verificar(d, viejo)).status).toBe(401);
    expect((await verificar(d, nuevo)).status).toBe(200);
    expect((await request(app).post("/auth/reenviar-codigo").send({ desafio: "x" })).status).toBe(401);
  });

  it("SMTP caído al enviar el código → 502 y no queda un código usable", async () => {
    await conDosPasos("a@ozama.do");
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("smtp caído"));
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await login("a@ozama.do");
    expect(r.status).toBe(502);
    expect(r.body).toEqual({ error: "No pudimos enviar el código, intenta de nuevo" });
    expect(await prisma.codigo.count({ where: { fechaUso: null } })).toBe(0);
    err.mockRestore();
  });

  it("recordar envía la cookie del dispositivo; el siguiente login con él entra sin código", async () => {
    await conDosPasos("a@ozama.do");
    const recordado = await dispositivoDe("a@ozama.do");
    const dispositivo = cookieDe(recordado, "dispositivo");
    expect(dispositivo).toMatch(/^[0-9a-f]{64}$/);
    const fila = await prisma.codigo.findFirstOrThrow({ where: { proposito: "DISPOSITIVO" } });
    expect(fila.codigoHash).not.toBe(dispositivo);
    const l = await login("a@ozama.do", recordado);
    expect(l.body).toEqual({ rol: "ADMIN_CLIENTE" });
  });

  it("dispositivo vencido, de otro usuario o inventado → vuelve a pedir código", async () => {
    await conDosPasos("a@ozama.do");
    await conDosPasos("b@ozama.do");
    const deA = await dispositivoDe("a@ozama.do");
    expect(cuerpo(await login("b@ozama.do", deA)).requiereCodigo).toBe(true);
    expect(cuerpo(await login("a@ozama.do").set("Cookie", conCookie(deA).Cookie.replace(cookieDe(deA, "dispositivo"), "inventado"))).requiereCodigo).toBe(true);
    await vencer("DISPOSITIVO");
    expect(cuerpo(await login("a@ozama.do", deA)).requiereCodigo).toBe(true);
  });

  it("restablecer la clave y desactivar los dos pasos invalidan los dispositivos", async () => {
    const token = await conDosPasos("a@ozama.do");
    const d1 = await dispositivoDe("a@ozama.do");
    expect((await dosPasos(token, false)).status).toBe(204);
    await dosPasos(token, true);
    expect(cuerpo(await login("a@ozama.do", d1)).requiereCodigo).toBe(true);

    await envejecer(); // la ventana de 3 códigos por 10 min
    const d2 = await dispositivoDe("a@ozama.do");
    await request(app).post("/auth/recuperar").send({ email: "a@ozama.do" });
    const link = vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/https?:\S+/)![0];
    await request(app).post("/auth/restablecer").send({ token: new URL(link).searchParams.get("token"), password: "nueva12345" });
    const l = await login("a@ozama.do", d2, "nueva12345");
    expect(cuerpo(l).requiereCodigo).toBe(true);
  });

  it("dos-pasos exige sesión y valida el cuerpo", async () => {
    expect((await request(app).patch("/perfil/dos-pasos").send({ activo: true, password: PASS })).status).toBe(401);
    const { token } = await crearEmpresa(app, {});
    expect((await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: "si" })).status).toBe(400);
  });
});
