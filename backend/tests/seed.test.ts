import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { aHoraLocal, parsearFecha } from "../src/lib/fechas.js";
import { usarProveedor } from "../src/ruteo/distancias.js";
import { auth } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const initDir = resolve(process.env.DB_INIT_DIR ?? "../db/init");
const aplicar = (archivo: string) =>
  execFileSync("npx", ["prisma", "db", "execute", "--file", archivo, "--url", process.env.DATABASE_URL ?? ""], { stdio: "pipe" });

const CUENTAS = [
  ["andrea.cabrera@plataformalog.do", "ADMIN_PLATAFORMA"],
  ["maria.rodriguez@districaribe.do", "ADMIN_CLIENTE"],
  ["kelvin.sosa@districaribe.do", "CLIENTE"],
  ["ramon.duarte@transduarte.do", "ADMIN_TRANSPORTISTA"],
  ["juan.perez@transduarte.do", "CONDUCTOR"],
  ["julio.almonte@transcibao.do", "ADMIN_TRANSPORTISTA"],
] as const;

type Login = { token: string; rol: string; requiereCodigo?: boolean };
async function ingresar(email: string, password: string): Promise<Login> {
  const r = await request(app).post("/auth/login").send({ email, password });
  expect(r.status).toBe(200);
  return r.body as Login;
}

beforeEach(() => {
  aplicar(resolve(initDir, "02_plataforma_logistica_seed.sql"));
});
afterEach(() => {
  vi.useRealTimers();
  usarProveedor(null);
});

// Santo Domingo → Santiago con coordenadas cercanas a las de la ruta 6 del seed.
const haciaSantiago = {
  origen: { direccion: "Av. San Vicente de Paúl #50", provincia: "Santo Domingo", lat: 18.49, lng: -69.86 },
  destino: { direccion: "Calle del Sol #90, Santiago", provincia: "Santiago", lat: 19.45, lng: -70.69 },
  volumenM3: 2, pesoKg: 500, bultos: 10, fechaRecogida: "2026-12-02",
};
const pedir = async (email: string, cuerpo: object) => {
  const { token } = await ingresar(email, "demo1234");
  return request(app).post("/pedidos").set(auth(token)).send(cuerpo);
};

describe("datos de demostración", () => {
  it.each(CUENTAS)("%s entra con demo1234, sin segundo paso, como %s", async (email, rol) => {
    const r = await ingresar(email, "demo1234");
    expect(r).toMatchObject({ token: expect.any(String) as string, rol });
    expect(r.requiereCodigo).toBeUndefined();
  });

  it("un pedido Santo Domingo → Santiago del 2 de dic antes del corte se consolida en la ruta 6", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const dia = parsearFecha("2026-12-02");
    vi.setSystemTime(new Date(aHoraLocal(dia, 12).getTime() - 2 * 24 * 3600 * 1000));
    const antes = await prisma.ruta.findUniqueOrThrow({ where: { id: 6 } });
    const r = await pedir("kelvin.sosa@districaribe.do", haciaSantiago);
    expect(r.status).toBe(201);
    const { pedido } = r.body as { pedido: { rutaId: number } };
    expect(pedido.rutaId).toBe(6);
    const despues = await prisma.ruta.findUniqueOrThrow({ where: { id: 6 } });
    expect(despues.pesoOcupadoKg.toNumber()).toBe(antes.pesoOcupadoKg.toNumber() + 500);
  });

  it("Transportes del Cibao está PENDIENTE y sus camiones no se eligen hasta que se apruebe", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 1, 9));
    const cibao = await prisma.transportista.findUniqueOrThrow({ where: { id: 6 } });
    expect(cibao.estado).toBe("PENDIENTE");
    await prisma.transportista.updateMany({ where: { id: { not: 6 } }, data: { estado: "RECHAZADO" } });
    const cuerpo = { ...haciaSantiago, fechaRecogida: "2026-12-10" };
    expect((await pedir("kelvin.sosa@districaribe.do", cuerpo)).status).toBe(409);
    // El seed no le da conductores a Transportes del Cibao: sin uno, ni aprobado tendría un camión asignable.
    await prisma.conductor.create({ data: { transportistaId: 6, nombre: "Chofer", cedula: "031-0000000-0", licencia: "L-1" } });
    await prisma.transportista.update({ where: { id: 6 }, data: { estado: "APROBADO" } });
    const r = await pedir("kelvin.sosa@districaribe.do", cuerpo);
    expect(r.status).toBe(201);
    const { pedido } = r.body as { pedido: { rutaId: number } };
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: pedido.rutaId } })).camionPlaca).toMatch(/^L3312|^L3318/);
  });

  it("la foto de entrega del seed es CARGA y, sin archivo en disco, responde 404", async () => {
    const { token } = await ingresar("maria.rodriguez@districaribe.do", "demo1234");
    const r = await request(app).get("/pedidos/1/foto-entrega").set(auth(token));
    expect(r.status).toBe(404);
  });
});

describe("db/crear-usuario.sql", () => {
  const correos = [
    ["ana.ejemplo@ejemplo.do", "CLIENTE"],
    ["luis.ejemplo@ejemplo.do", "CONDUCTOR"],
    ["eva.ejemplo@ejemplo.do", "ADMIN_PLATAFORMA"],
  ] as const;

  beforeEach(() => {
    aplicar(resolve(initDir, "../crear-usuario.sql"));
  });

  it.each(correos)("%s entra con la clave de la plantilla como %s", async (email, rol) => {
    expect(await ingresar(email, "ClaveTemporal1")).toMatchObject({ rol });
  });

  it("el conductor queda enlazado a su conductor y ve rutas como CONDUCTOR", async () => {
    const u = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { correo: "luis.ejemplo@ejemplo.do" } });
    expect(u.conductorId).not.toBeNull();
    const { token } = await ingresar("luis.ejemplo@ejemplo.do", "ClaveTemporal1");
    const r = await request(app).get("/rutas").set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body).toEqual([]);
  });
});
