import { EventEmitter } from "node:events";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { ejecutarJobs } from "../src/jobs.js";
import { vigilarProceso } from "../src/lib/registro.js";
import { auth, conCookie, crearEmpresa, crearTransportista, crearUsuario, datosEmpresa } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
let log: MockInstance<typeof console.log>;
beforeEach(() => { log = vi.spyOn(console, "log").mockImplementation(() => undefined); });
afterEach(() => vi.restoreAllMocks());

type Linea = Record<string, unknown>;
const lineas = () => log.mock.calls.map(([l]) => JSON.parse(String(l)) as Linea);
const eventos = () => lineas().filter((l) => l.mensaje === "Evento");
const evento = (nombre: string) => eventos().find((e) => e.evento === nombre);

describe("eventos de valor (OWASP A09)", () => {
  it("registrarse, entrar y salir dejan su evento con la cuenta, sin el correo ni la clave", async () => {
    const d = datosEmpresa();
    await crearEmpresa(app, d);
    const { id } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { correo: d.email } });
    const cuenta = `cliente:${id}`;
    const r = await request(app).post("/auth/login").send({ email: d.email, password: d.password }).expect(200);
    await request(app).post("/auth/logout").set(conCookie(r)).expect(204);
    expect(eventos().map((e) => e.evento)).toEqual(["cuenta_registrada", "sesion_iniciada", "sesion_cerrada"]);
    expect(evento("cuenta_registrada")).toMatchObject({ nivel: "info", cuenta, rol: "ADMIN_CLIENTE" });
    expect(evento("sesion_iniciada")).toMatchObject({ cuenta, rol: "ADMIN_CLIENTE" });
    expect(evento("sesion_iniciada")?.peticion).toBeDefined();
    expect(evento("sesion_cerrada")).toMatchObject({ cuenta });
    expect(JSON.stringify(lineas())).not.toContain(d.email);
    expect(JSON.stringify(lineas())).not.toContain(d.password);
  });

  it("salir sin sesión también queda, sin cuenta", async () => {
    await request(app).post("/auth/logout").expect(204);
    expect(evento("sesion_cerrada")?.cuenta).toBeUndefined();
  });

  it("cambiar la clave, la verificación en dos pasos y la cuenta bancaria", async () => {
    const { token, transportistaId } = await crearTransportista(app);
    const { id } = await prisma.usuarioTransportista.findFirstOrThrow({ where: { transportistaId } });
    const cuentaBancaria = { banco: "Banreservas", tipo: "AHORROS", numero: "9601234567", titular: "Transportes", password: "secreta123" };
    await request(app).put("/perfil/cuenta-bancaria").set(auth(token)).send(cuentaBancaria).expect(200);
    await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: "secreta123" }).expect(204);
    await request(app).patch("/perfil/password").set(auth(token)).send({ actual: "secreta123", nueva: "otra-clave-9" }).expect(204);
    const cuenta = `transportista:${id}`;
    expect(eventos()).toEqual(expect.arrayContaining([
      expect.objectContaining({ evento: "cuenta_bancaria_cambiada", cuenta }),
      expect.objectContaining({ evento: "dos_pasos_cambiado", cuenta, activo: true }),
      expect.objectContaining({ evento: "clave_cambiada", cuenta }),
    ]));
    expect(JSON.stringify(lineas())).not.toContain("9601234567");
  });

  it("la plataforma revisa un transportista", async () => {
    const { transportistaId } = await crearTransportista(app, { aprobado: false });
    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    await request(app).patch(`/admin/transportistas/${transportistaId}`).set(auth(admin.token)).send({ estado: "APROBADO" }).expect(204);
    expect(evento("transportista_revisado")).toMatchObject({ cuenta: `admin:${admin.id}`, transportista: transportistaId, estado: "APROBADO" });
  });

  it("operadores y tarjetas de la empresa", async () => {
    const e = await crearEmpresa(app);
    const o = await request(app).post("/operadores").set(auth(e.token))
      .send({ nombre: "Luis", email: `luis${Date.now()}@x.do`, telefono: "8095550000", sucursalId: e.sucursalId }).expect(201);
    const id = (o.body as { id: number }).id;
    await request(app).patch(`/operadores/${id}`).set(auth(e.token)).send({ activo: false }).expect(200);
    const t = await request(app).post("/tarjetas").set(auth(e.token))
      .send({ numero: "5555555555554444", mes: 1, anio: 2099, cvv: "321", titular: "Ana" }).expect(201);
    const tarjeta = (t.body as { id: number }).id;
    await request(app).delete(`/tarjetas/${tarjeta}`).set(auth(e.token)).expect(200);
    expect(evento("operador_creado")).toMatchObject({ operador: id });
    expect(evento("operador_cambiado")).toMatchObject({ operador: id, activo: false });
    expect(evento("tarjeta_registrada")).toMatchObject({ tarjeta });
    expect(evento("tarjeta_eliminada")).toMatchObject({ tarjeta });
    expect(JSON.stringify(lineas())).not.toContain("5555555555554444");
  });
});

describe("jobs", () => {
  it("escriben una línea al arrancar, cuando hacen algo o en el minuto :00; si no, nada", async () => {
    await ejecutarJobs(new Date(2026, 11, 1, 10, 16));
    expect(lineas().filter((l) => l.mensaje === "Jobs")).toHaveLength(1);
    vi.mocked(console.log).mockClear();
    await ejecutarJobs(new Date(2026, 11, 1, 10, 17));
    expect(lineas().filter((l) => l.mensaje === "Jobs")).toEqual([]);
    await ejecutarJobs(new Date(2026, 11, 1, 11, 0));
    expect(lineas().find((l) => l.mensaje === "Jobs")).toMatchObject({ nivel: "info", rutasCerradas: 0, liquidacionesPagadas: 0 });
  });
});

describe("vigilarProceso", () => {
  it("una promesa sin manejar queda como error y el proceso sigue", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const proceso = new EventEmitter();
    const salir = vi.fn();
    vigilarProceso(proceso, salir);
    proceso.emit("unhandledRejection", new Error("se escapó"));
    expect(JSON.parse(String(error.mock.calls[0][0]))).toMatchObject({ nivel: "error", mensaje: "Promesa rechazada sin manejar", error: "se escapó" });
    expect(salir).not.toHaveBeenCalled();
  });

  it("una excepción no capturada queda como error y el proceso se cierra con 1", () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const proceso = new EventEmitter();
    const salir = vi.fn();
    vigilarProceso(proceso, salir);
    proceso.emit("uncaughtException", new Error("bum"));
    expect(JSON.parse(String(error.mock.calls[0][0]))).toMatchObject({ nivel: "error", error: "bum" });
    vi.advanceTimersByTime(2000);
    expect(salir).toHaveBeenCalledWith(1);
    vi.useRealTimers();
  });
});
