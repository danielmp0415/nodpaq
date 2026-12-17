import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

const app = createApp();
const santiago = {
  origen: { direccion: "Autopista Duarte Km 3", provincia: "Santiago", lat: 19.45, lng: -70.69 },
  destino: { direccion: "Av. 27 de Febrero, Santiago", provincia: "Santiago", lat: 19.48, lng: -70.7 },
};
type Parada = { orden: number; tipo: string; pedidoId: number; direccion: string; pesoKg: number; volumenM3: number; bultos: number; estadoPedido: string; contacto: object };
type Ruta = { id: number; placa: string; costoPorKm?: number; costoTotal?: number; paradas: Parada[]; conductor: { nombre: string; telefono: string | null } };

type Flota = { token: string; transportistaId: number; placa: string; conductor: { token: string; conductorId: number } };
async function flota(): Promise<Flota> {
  const t = await crearTransportista(app);
  const { placa } = await crearCamion(app, t.token);
  const co = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  const u = await prisma.usuarioTransportista.update({ where: { id: co.id }, data: { telefono: "8095550000" } });
  return { ...t, placa, conductor: { token: co.token, conductorId: u.conductorId! } };
}

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let t1: Flota;
let t2: Flota;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  t1 = await flota();
  t2 = await flota();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function crear(extra: Record<string, unknown> = {}): Promise<{ id: number; rutaId: number }> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: { id: number; rutaId: number } }).pedido;
}
const get = (ruta: string, token: string) => request(app).get(ruta).set(auth(token));
const patch = (id: number, conductorId: number, token = t1.token) => request(app).patch(`/rutas/${id}`).set(auth(token)).send({ conductorId });
// El primer pedido va al camión de t1 (placa menor); el de Santiago, ese mismo día, al de t2.
async function dosRutas() {
  const a = await crear();
  const b = await crear(santiago);
  return { a, b };
}

describe("GET /rutas", () => {
  it("ADMIN_TRANSPORTISTA lista solo rutas de su flota con costos, conductor y paradas", async () => {
    await prisma.usuarioCliente.updateMany({ where: { empresaId: cliente.clienteId }, data: { telefono: "8091112222" } });
    const { a } = await dosRutas();
    const r = await get("/rutas", t1.token);
    expect(r.status).toBe(200);
    const rutas = r.body as Ruta[];
    expect(rutas.map((x) => x.id)).toEqual([a.rutaId]);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    const empresa = await prisma.empresa.findUniqueOrThrow({ where: { id: cliente.clienteId } });
    expect(rutas[0]).toMatchObject({
      estado: "ABIERTA", fechaRecogida: fechaEnDias(2), placa: t1.placa, conductor: { nombre: "Cond", telefono: "8095550000" },
      distanciaTotalKm: ruta.distanciaTotalKm!.toNumber(), costoPorKm: 5000, costoTotal: ruta.costoTotal.toNumber(),
      horaSalida: ruta.fechaSalida.toISOString(), capacidadPesoKg: 10000, capacidadVolumenM3: 30,
      transportista: { id: t1.transportistaId },
    });
    expect(rutas[0].paradas).toEqual([
      expect.objectContaining({ orden: 0, tipo: "RECOGIDA", pedidoId: a.id, direccion: "Av. Isabel Aguiar 120, Herrera", pesoKg: 1000, volumenM3: 2, bultos: 10, estadoPedido: "ASIGNADO", empresaId: cliente.clienteId }),
      expect.objectContaining({ orden: 1, tipo: "ENTREGA", pedidoId: a.id }),
    ]);
    expect(rutas[0].paradas[0].contacto).toEqual({ empresa: empresa.nombre, sucursal: "Principal", nombre: expect.any(String) as string, telefono: "8091112222" });
    expect(rutas[0].paradas[1].contacto).toEqual({ empresa: empresa.nombre, sucursal: null, nombre: "Ana Pérez", telefono: "809-555-0101" });
    expect(JSON.stringify(rutas)).not.toContain("codigoEntrega");
  });

  it("CONDUCTOR lista solo las de su camión, sin costos ni codigoEntrega; sin rutas → []", async () => {
    const { b } = await dosRutas();
    const r = await get("/rutas", t2.conductor.token);
    const rutas = r.body as Ruta[];
    expect(rutas.map((x) => x.id)).toEqual([b.rutaId]);
    expect(rutas[0]).not.toHaveProperty("costoPorKm");
    expect(rutas[0]).not.toHaveProperty("costoTotal");
    expect(rutas[0].paradas[0].contacto).toMatchObject({ telefono: "" });
    expect(JSON.stringify(rutas)).not.toContain("codigoEntrega");
    const libre = await crearUsuario("CONDUCTOR", { transportistaId: t1.transportistaId });
    expect((await get("/rutas", libre.token)).body).toEqual([]);
  });

  it("?fecha= filtra por día; ADMIN_PLATAFORMA ve todas; fecha inválida → 400; cliente → 403", async () => {
    const { a, b } = await dosRutas();
    const c = await crear({ fechaRecogida: fechaEnDias(3) });
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect(((await get("/rutas", ap.token)).body as Ruta[]).map((x) => x.id)).toEqual([a.rutaId, b.rutaId, c.rutaId]);
    expect(((await get(`/rutas?fecha=${fechaEnDias(3)}`, ap.token)).body as Ruta[]).map((x) => x.id)).toEqual([c.rutaId]);
    expect(((await get(`/rutas?fecha=${fechaEnDias(2)}`, t1.token)).body as Ruta[]).map((x) => x.id)).toEqual([a.rutaId]);
    expect((await get("/rutas?fecha=2027-02-30", ap.token)).status).toBe(400);
    // Consultas por lote: las paradas de las 3 rutas salen de una sola consulta.
    const paradas = vi.spyOn(prisma.paradaRuta, "findMany");
    expect(((await get("/rutas", ap.token)).body as Ruta[])).toHaveLength(3);
    expect(paradas).toHaveBeenCalledTimes(1);
    expect((await get("/rutas", cliente.token)).status).toBe(403);
  });
});

describe("PATCH /rutas/:id", () => {
  it("reasigna el conductor y devuelve la RutaDTO", async () => {
    const a = await crear();
    const otro = await prisma.conductor.create({ data: { transportistaId: t1.transportistaId, nombre: "Pedro", cedula: "R1", licencia: "L" } });
    const r = await patch(a.rutaId, otro.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: a.rutaId, conductor: { nombre: "Pedro", telefono: null } });
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).conductorId).toBe(otro.id);
  });

  it("ruta ajena → 404; conductor ajeno → 404; solo ADMIN_TRANSPORTISTA", async () => {
    const { a, b } = await dosRutas();
    const ajena = await patch(b.rutaId, t1.conductor.conductorId);
    expect(ajena.status).toBe(404);
    expect(ajena.body).toEqual({ error: "Ruta no encontrada" });
    const conductor = await patch(a.rutaId, t2.conductor.conductorId);
    expect(conductor.status).toBe(404);
    expect(conductor.body).toEqual({ error: "Conductor no encontrado" });
    expect((await patch(a.rutaId, t1.conductor.conductorId, t1.conductor.token)).status).toBe(403);
    expect((await request(app).patch(`/rutas/${a.rutaId}`).set(auth(t1.token)).send({})).status).toBe(400);
  });

  it("ruta en curso o completada → 409; conductor con otra ruta ese día → 409", async () => {
    const a = await crear();
    const otro = await prisma.conductor.create({ data: { transportistaId: t1.transportistaId, nombre: "Pedro", cedula: "R2", licencia: "L" } });
    const segundo = await crearCamion(app, t1.token);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    await prisma.ruta.create({ data: { ...ruta, id: undefined, camionPlaca: segundo.placa, conductorId: otro.id } });
    const ocupado = await patch(a.rutaId, otro.id);
    expect(ocupado.status).toBe(409);
    expect(ocupado.body).toEqual({ error: "El conductor ya tiene otra ruta ese día" });
    for (const estado of ["EN_CURSO", "COMPLETADA"]) {
      await prisma.ruta.update({ where: { id: a.rutaId }, data: { estado } });
      expect((await patch(a.rutaId, t1.conductor.conductorId)).status).toBe(409);
    }
  });
});
