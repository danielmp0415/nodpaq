import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, cookieDe, crearEmpresa, crearTransportista, espiarEventos } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const app = createApp();
const recuperar = (email: string) => request(app).post("/auth/recuperar").send({ email });
const restablecer = (token: string, password: string) => request(app).post("/auth/restablecer").send({ token, password });
const login = (email: string, password: string) => request(app).post("/auth/login").send({ email, password });
const tokenEnviado = () => {
  const texto = vi.mocked(enviarCorreo).mock.lastCall![0].texto;
  return new URL(texto.match(/https?:\S+/)![0]).searchParams.get("token")!;
};

beforeEach(() => {
  vi.mocked(enviarCorreo).mockReset();
  vi.mocked(enviarCorreo).mockResolvedValue(undefined);
});

describe("recuperación de contraseña", () => {
  it("restablecer queda en la actividad de la cuenta como clave cambiada", async () => {
    await crearEmpresa(app, { email: "act-rec@ozama.do" });
    await recuperar("act-rec@ozama.do");
    expect((await restablecer(tokenEnviado(), "nueva12345")).status).toBe(204);
    const { id } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { correo: "act-rec@ozama.do" } });
    expect(await prisma.actividadCuenta.findMany({ where: { tabla: "cliente", usuarioId: id }, select: { tipo: true } })).toEqual([{ tipo: "CLAVE_CAMBIADA" }]);
  });

  it("recuperar envía enlace y restablecer cambia la clave una sola vez", async () => {
    await crearEmpresa(app, { email: "a@ozama.do" });
    expect((await recuperar("a@ozama.do")).status).toBe(204);
    expect(vi.mocked(enviarCorreo).mock.calls[0][0].para).toBe("a@ozama.do");
    const token = tokenEnviado();
    const eventos = espiarEventos();
    expect((await restablecer(token, "nueva12345")).status).toBe(204);
    expect(eventos()).toEqual([expect.objectContaining({ evento: "clave_restablecida", cuenta: expect.stringMatching(/^cliente:\d+$/) as string })]);
    expect((await login("a@ozama.do", "nueva12345")).status).toBe(200);
    expect((await login("a@ozama.do", "secreta123")).status).toBe(401);
    expect((await restablecer(token, "otra12345")).status).toBe(400);
  });

  it("restablecer revoca los tokens anteriores; el login nuevo sirve", async () => {
    const { token: viejo } = await crearEmpresa(app, { email: "r@ozama.do" });
    const sesion = () => request(app).get("/perfil/x");
    await recuperar("r@ozama.do");
    await restablecer(tokenEnviado(), "nueva12345");
    const nuevo = cookieDe(await login("r@ozama.do", "nueva12345"), "sesion");
    expect((await sesion().set(auth(viejo))).status).toBe(401);
    expect((await sesion().set(auth(nuevo))).status).not.toBe(401);
  });

  it("guarda solo el hash del token y funciona con usuarios de transportista", async () => {
    await crearTransportista(app);
    const u = await prisma.usuarioTransportista.findFirstOrThrow();
    await recuperar(u.correo);
    const token = tokenEnviado();
    const fila = await prisma.codigo.findFirstOrThrow();
    expect(fila.codigoHash).not.toBe(token);
    expect(fila).toMatchObject({ proposito: "RECUPERAR_CLAVE", usuarioTransportistaId: u.id, correoDestino: u.correo });
    expect((await restablecer(token, "nueva12345")).status).toBe(204);
    expect((await login(u.correo, "nueva12345")).status).toBe(200);
  });

  it("email inexistente → 204 y no envía correo", async () => {
    expect((await recuperar("nadie@ozama.do")).status).toBe(204);
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("usuario no ACTIVO (SUSPENDIDO) → 204 y no envía correo", async () => {
    await crearEmpresa(app, { email: "s@ozama.do" });
    await prisma.usuarioCliente.update({ where: { correo: "s@ozama.do" }, data: { estado: "SUSPENDIDO" } });
    expect((await recuperar("s@ozama.do")).status).toBe(204);
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("si el correo falla igual responde 204", async () => {
    await crearEmpresa(app, { email: "a@ozama.do" });
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("smtp caído"));
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await recuperar("a@ozama.do")).status).toBe(204);
    await vi.waitFor(() => expect(err).toHaveBeenCalled());
    err.mockRestore();
  });

  it("token vencido, inventado o clave corta → 400", async () => {
    await crearEmpresa(app, { email: "a@ozama.do" });
    await recuperar("a@ozama.do");
    const token = tokenEnviado();
    await prisma.codigo.updateMany({ data: { fechaExpiracion: new Date(Date.now() - 1000) } });
    const r = await restablecer(token, "nueva12345");
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: "Token inválido o vencido" });
    expect((await restablecer("inventado", "nueva12345")).status).toBe(400);
    expect((await restablecer(token, "corta")).status).toBe(400);
  });

  it("email con formato inválido → 400", async () => {
    expect((await recuperar("no-es-correo")).status).toBe(400);
  });

  it("pedir otro enlace invalida el anterior", async () => {
    await crearEmpresa(app, { email: "a@ozama.do" });
    await recuperar("a@ozama.do");
    const viejo = tokenEnviado();
    await recuperar("a@ozama.do");
    expect((await restablecer(viejo, "nueva12345")).status).toBe(400);
    expect((await restablecer(tokenEnviado(), "nueva12345")).status).toBe(204);
  });
});
