import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import jwt from "jsonwebtoken";
import { config } from "../src/config.js";
import { auth, crearEmpresa, crearUsuario, datosEmpresa } from "./helpers.js";

const app = createApp();
let log: MockInstance<typeof console.log>;
beforeEach(() => { log = vi.spyOn(console, "log").mockImplementation(() => undefined); });
afterEach(() => vi.restoreAllMocks());

type Linea = Record<string, unknown>;
const lineas = () => log.mock.calls.map(([l]) => JSON.parse(String(l)) as Linea);
const peticion = () => vi.waitFor(() => {
  const l = lineas().find((x) => x.mensaje === "Petición");
  expect(l).toBeDefined();
  return l!;
});
const eventos = () => lineas().filter((l) => l.mensaje === "Seguridad");

describe("registro de peticiones", () => {
  it("una línea con ruta agrupada, código, duración y el mismo identificador que la respuesta; sin los datos de «?»", async () => {
    const r = await request(app).get("/pedidos/12/ruta?token=secreto");
    const l = await peticion();
    expect(l).toMatchObject({ nivel: "info", metodo: "GET", url: "/pedidos/12/ruta", ruta: "/pedidos/:id/ruta", codigo: 401, peticion: r.headers["x-request-id"] });
    expect(typeof l.ms).toBe("number");
    expect(JSON.stringify(lineas())).not.toContain("secreto");
  });

  it("con sesión dice la cuenta y el rol", async () => {
    const u = await crearUsuario("ADMIN_PLATAFORMA");
    await request(app).get("/perfil").set(auth(u.token));
    expect(await peticion()).toMatchObject({ codigo: 200, rol: "ADMIN_PLATAFORMA", cuenta: `admin:${u.id}` });
  });

  it("los errores no controlados llevan el identificador de su petición", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(prisma, "$queryRaw").mockRejectedValue(new Error("BD caída"));
    const r = await request(app).get("/health");
    expect(JSON.parse(String(error.mock.calls[0][0]))).toMatchObject({ nivel: "error", peticion: r.headers["x-request-id"] });
  });
});

describe("eventos de seguridad", () => {
  it("login fallido y cuenta bloqueada, sin el correo ni la clave", async () => {
    const { email } = datosEmpresa();
    await crearEmpresa(app, { email });
    const { id } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { correo: email } });
    for (let i = 0; i < 6; i++) await request(app).post("/auth/login").send({ email, password: "clave-mala-9" });
    expect(eventos().map((e) => e.evento)).toEqual([...Array<string>(5).fill("login_fallido"), "cuenta_bloqueada"]);
    expect(eventos()[0]).toMatchObject({ nivel: "aviso", cuenta: `cliente:${id}` });
    expect(eventos()[0].peticion).toBeDefined();
    expect(JSON.stringify(lineas())).not.toContain(email);
    expect(JSON.stringify(lineas())).not.toContain("clave-mala-9");
  });

  it("sin token es un visitante: 401 sin evento", async () => {
    expect((await request(app).get("/perfil")).status).toBe(401);
    expect(eventos()).toEqual([]);
  });

  it("un token vencido, uno falsificado o uno revocado dejan «sesion_invalida» con su motivo", async () => {
    const u = await crearUsuario("ADMIN_PLATAFORMA");
    const datos = jwt.decode(u.token) as Record<string, unknown>;
    const vencido = jwt.sign({ ...datos, exp: Math.floor(Date.now() / 1000) - 60 }, config.jwtSecret);
    const falso = jwt.sign(datos, "otro-secreto");
    for (const t of [vencido, falso]) expect((await request(app).get("/perfil").set(auth(t))).status).toBe(401);
    await prisma.usuarioAdmin.update({ where: { id: u.id }, data: { versionSesion: { increment: 1 } } });
    expect((await request(app).get("/perfil").set(auth(u.token))).status).toBe(401);
    expect(eventos()).toEqual([
      expect.objectContaining({ evento: "sesion_invalida", motivo: "vencida" }),
      expect.objectContaining({ evento: "sesion_invalida", motivo: "invalida" }),
      expect.objectContaining({ evento: "sesion_invalida", motivo: "revocada", cuenta: `admin:${u.id}` }),
    ]);
    expect(eventos()[0].cuenta).toBeUndefined(); // de un token que no vale no se cree lo que dice
  });

  it("entrar a una función de otro rol deja «acceso_denegado»", async () => {
    const { token } = await crearEmpresa(app);
    expect((await request(app).get("/admin/transportistas").set(auth(token))).status).toBe(403);
    expect(eventos()).toEqual([expect.objectContaining({ evento: "acceso_denegado", cuenta: expect.stringMatching(/^cliente:\d+$/) as string, rol: "ADMIN_CLIENTE" })]);
  });
});
