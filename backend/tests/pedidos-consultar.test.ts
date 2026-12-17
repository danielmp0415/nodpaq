import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enmascararPlan } from "../src/core/pedidos/pedidos.plan.js";
import { usarProveedor } from "../src/ruteo/distancias.js";
import { auth, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};

type Ped = { id: number; estado: string; rutaId: number; precioCotizado: number; precioIndividual: number; ahorro: number; participacion: number; tonKm: number; sucursal: { id: number } };
type Parada = { orden: number; tipo: string; propia: boolean; direccion?: string; pedidoId?: number; lat: number; lng: number };
type Plan = { rutaId: number; estado: string; distanciaTotalKm: number; paradas: Parada[]; ocupacion: { capacidadPesoKg: number; capacidadVolumenM3: number; cargas: object[] } };

let cedula = 0;
let a: Awaited<ReturnType<typeof crearEmpresa>>;
let b: Awaited<ReturnType<typeof crearEmpresa>>;
beforeEach(async () => {
  a = await crearEmpresa(app);
  b = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: `Q${++cedula}`, licencia: "L" } });
});
afterEach(() => usarProveedor(null));

async function crear(token: string, extra: Record<string, unknown> = {}): Promise<Ped> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Ped }).pedido;
}
const get = (ruta: string, token: string) => request(app).get(ruta).set(auth(token));

describe("GET /pedidos", () => {
  it("lista solo los de mi empresa, más reciente primero", async () => {
    const p1 = await crear(a.token, { fechaRecogida: "2099-01-05" });
    const p2 = await crear(a.token, { fechaRecogida: "2099-01-06" });
    await crear(b.token, { fechaRecogida: "2099-01-07" });
    const r = await get("/pedidos", a.token);
    expect(r.status).toBe(200);
    expect((r.body as Ped[]).map((p) => p.id)).toEqual([p2.id, p1.id]);
  });

  it("GET /pedidos/:id de otra empresa → 404; id inválido → 400", async () => {
    const p = await crear(b.token);
    const r = await get(`/pedidos/${p.id}`, a.token);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "Pedido no encontrado" });
    expect((await get("/pedidos/abc", a.token)).status).toBe(400);
    expect((await get("/pedidos?sucursalId=0", a.token)).status).toBe(400);
  });

  it("CLIENTE de la sucursal A no ve la B; ADMIN_CLIENTE ve ambas y filtra con ?sucursalId", async () => {
    const sucB = await crearSucursal(app, a.token, "Sucursal B");
    const clienteA = await crearUsuario("CLIENTE", { clienteId: a.clienteId, sucursalId: a.sucursalId });
    const clienteB = await crearUsuario("CLIENTE", { clienteId: a.clienteId, sucursalId: sucB.id });
    const pA = await crear(clienteA.token);
    const pB = await crear(clienteB.token, cercano);
    expect(((await get("/pedidos", clienteA.token)).body as Ped[]).map((p) => p.id)).toEqual([pA.id]);
    expect((await get(`/pedidos/${pB.id}`, clienteA.token)).status).toBe(404);
    expect(((await get("/pedidos", a.token)).body as Ped[]).map((p) => p.id).sort()).toEqual([pA.id, pB.id].sort());
    expect(((await get(`/pedidos?sucursalId=${sucB.id}`, a.token)).body as Ped[]).map((p) => p.id)).toEqual([pB.id]);
    // El filtro de sucursal nunca amplía el alcance del CLIENTE.
    expect((await get(`/pedidos?sucursalId=${sucB.id}`, clienteA.token)).body).toEqual([]);
  });

  it("pedido creado por el Cliente Administrador aparece en su sucursal principal", async () => {
    const p = await crear(a.token);
    const clientePrincipal = await crearUsuario("CLIENTE", { clienteId: a.clienteId, sucursalId: a.sucursalId });
    expect(p.sucursal.id).toBe(a.sucursalId);
    expect(((await get("/pedidos", clientePrincipal.token)).body as Ped[]).map((x) => x.id)).toEqual([p.id]);
  });

  it("ADMIN_PLATAFORMA ve pedidos de todas las empresas; CONDUCTOR → 403", async () => {
    await crear(a.token, { fechaRecogida: "2099-01-05" });
    await crear(b.token, { fechaRecogida: "2099-01-06" });
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect(((await get("/pedidos", ap.token)).body as Ped[]).length).toBe(2);
    const t = await crearTransportista(app);
    const co = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    for (const ruta of ["/pedidos", "/pedidos/1", "/pedidos/1/ruta"]) expect((await get(ruta, co.token)).status).toBe(403);
  });
});

describe("GET /pedidos/:id", () => {
  it("devuelve estado ASIGNADO, precioIndividual, ahorro y participacion leídos de BD", async () => {
    const p1 = await crear(a.token);
    const p2 = await crear(b.token, cercano);
    const r = await get(`/pedidos/${p2.id}`, b.token);
    const d = r.body as Ped;
    expect(d).toMatchObject({ estado: "ASIGNADO", rutaId: p1.rutaId, precioCotizado: p2.precioCotizado, precioIndividual: p2.precioIndividual, ahorro: p2.ahorro });
    expect(d.ahorro).toBeGreaterThan(0);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: p1.rutaId }, include: { camion: true } });
    expect(r.body).toMatchObject({ transporte: { placa: ruta.camionPlaca, conductor: "C", transportista: { id: ruta.camion.transportistaId } } });
    expect(d.participacion).toBeGreaterThan(0);
    expect(d.participacion).toBeLessThan(1);
    expect(d.tonKm).toBeGreaterThan(0);
    const otro = (await get(`/pedidos/${p1.id}`, a.token)).body as Ped;
    expect(otro.participacion + d.participacion).toBeCloseTo(1, 2);
  });
});

describe("GET /pedidos/:id/ruta", () => {
  it("paradas ordenadas y sin direcciones ni ids ajenos", async () => {
    const pA = await crear(a.token);
    const pB = await crear(b.token, cercano);
    const r = await get(`/pedidos/${pA.id}/ruta`, a.token);
    expect(r.status).toBe(200);
    const plan = r.body as Plan;
    expect(plan).toMatchObject({ rutaId: pA.rutaId, estado: "ABIERTA" });
    expect(plan.distanciaTotalKm).toBeGreaterThan(0);
    expect(plan.paradas.map((p) => p.orden)).toEqual([0, 1, 2, 3]);
    const ajenas = plan.paradas.filter((p) => !p.propia);
    expect(ajenas).toHaveLength(2);
    ajenas.forEach((p) => {
      expect(p).not.toHaveProperty("direccion");
      expect(p).not.toHaveProperty("pedidoId");
      expect(p.lat).toBe(Math.round(p.lat * 100) / 100);
      expect(p.lng).toBe(Math.round(p.lng * 100) / 100);
    });
    const propias = plan.paradas.filter((p) => p.propia);
    expect(propias.map((p) => [p.lat, p.lng])).toEqual([[18.48, -69.965], [18.555, -69.9]]);
    expect(ajenas.map((p) => [p.lat, p.lng])).toEqual([[18.49, -69.95], [18.55, -69.91]]);
    expect(propias.every((p) => p.direccion !== undefined && p.pedidoId === pA.id)).toBe(true);
    expect(JSON.stringify(plan)).not.toContain(`"pedidoId":${pB.id}`);
  });

  it("ocupacion: mi carga etiquetada TÚ y las demás B, C en orden de recogida", async () => {
    const pA = await crear(a.token);
    const pB = await crear(b.token, cercano);
    const c = await crearEmpresa(app);
    const pC = await crear(c.token, { ...cercano, origen: { ...cercano.origen, lat: 18.495 }, pesoKg: 500, volumenM3: 1 });
    const planA = (await get(`/pedidos/${pA.id}/ruta`, a.token)).body as Plan;
    expect(planA.ocupacion).toMatchObject({ capacidadPesoKg: 10000, capacidadVolumenM3: 30 });
    expect(planA.ocupacion.cargas.map((x) => (x as { etiqueta: string }).etiqueta)).toEqual(["TÚ", "B", "C"]);
    planA.ocupacion.cargas.forEach((x) => expect(x).not.toHaveProperty("pedidoId"));
    // Orden de recogida = orden de las paradas RECOGIDA; C (500 kg) es el pedido de la tercera empresa.
    const pesos = new Map([[pA.id, 1000], [pB.id, 1000], [pC.id, 500]]);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    const completo = (await get(`/pedidos/${pA.id}/ruta`, ap.token)).body as Plan;
    const orden = completo.paradas.filter((p) => p.tipo === "RECOGIDA").map((p) => pesos.get(p.pedidoId!));
    expect(planA.ocupacion.cargas.map((x) => (x as { pesoKg: number }).pesoKg)).toEqual(orden);
  });

  it("pedido de otra empresa → 404", async () => {
    const pB = await crear(b.token);
    expect((await get(`/pedidos/${pB.id}/ruta`, a.token)).status).toBe(404);
  });

  it("pedido sin ruta → 404; ADMIN_PLATAFORMA conserva direcciones e ids", async () => {
    const pA = await crear(a.token);
    const pB = await crear(b.token, cercano);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    const plan = (await get(`/pedidos/${pA.id}/ruta`, ap.token)).body as Plan;
    expect(plan.paradas.every((p) => p.direccion !== undefined && p.pedidoId !== undefined)).toBe(true);
    expect(plan.paradas.some((p) => p.pedidoId === pB.id && !p.propia)).toBe(true);
    await prisma.pedido.update({ where: { id: pB.id }, data: { rutaId: null } });
    const r = await get(`/pedidos/${pB.id}/ruta`, b.token);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "El pedido no tiene ruta" });
  });
});

describe("enmascararPlan", () => {
  it("quita direccion y pedidoId de paradas ajenas salvo para ADMIN_PLATAFORMA", () => {
    const base = { rutaId: 1, estado: "ABIERTA" as const, estadoOperativo: "EN_CONSOLIDACION" as const, progreso: { hechas: 1, total: 2 }, distanciaTotalKm: 1, ocupacion: { capacidadPesoKg: 1, capacidadVolumenM3: 1, cargas: [{ pedidoId: 9, pesoKg: 1, volumenM3: 1 }, { pedidoId: 7, pesoKg: 1, volumenM3: 1 }] } };
    const parada = (pedidoId: number) => ({ orden: 0, tipo: "RECOGIDA" as const, pedidoId, lat: 1, lng: 2, direccion: "x", horaEstimada: null, completadaEn: "2026-11-26T12:00:00.000Z" });
    const plan = { ...base, paradas: [parada(7), parada(9)] };
    const ajena = { ...parada(9), lat: 18.4949, lng: -69.9551 };
    const c = enmascararPlan({ ...plan, paradas: [parada(7), ajena] }, 7, "CLIENTE");
    expect(c.paradas).toEqual([{ ...parada(7), propia: true }, { orden: 0, tipo: "RECOGIDA", lat: 18.49, lng: -69.96, horaEstimada: null, completadaEn: "2026-11-26T12:00:00.000Z", propia: false }]);
    expect(c.ocupacion.cargas.map((x) => x.etiqueta)).toEqual(["B", "TÚ"]);
    expect(enmascararPlan(plan, 7, "ADMIN_PLATAFORMA").paradas[1]).toMatchObject({ pedidoId: 9, direccion: "x", propia: false });
  });
});

describe("incidencias en el detalle del pedido", () => {
  it("trae las de su ruta sin el detalle del conductor; la nota solo de las propias; las de otra ruta no", async () => {
    const propio = await crear(a.token, cercano);
    const ajeno = await crear(b.token, cercano);
    const otraRuta = await crear(b.token, { ...cercano, fechaRecogida: "2099-02-01" });
    expect(ajeno.rutaId).toBe(propio.rutaId);
    expect(otraRuta.rutaId).not.toBe(propio.rutaId);
    const tipo = await prisma.tipoIncidencia.findFirstOrThrow();
    const resueltaEn = new Date("2099-01-01T15:00:00Z");
    await prisma.incidencia.create({
      data: { tipoId: tipo.id, pedidoId: ajeno.id, detalle: "Cliente Empresa B no estaba", estado: "RESUELTA", resueltaEn, notaResolucion: "Empresa B reprogramó" },
    });
    await prisma.incidencia.create({ data: { tipoId: tipo.id, pedidoId: propio.id, detalle: "x", estado: "RESUELTA", resueltaEn, notaResolucion: "Se reprogramó" } });
    await prisma.incidencia.create({ data: { tipoId: tipo.id, pedidoId: otraRuta.id, detalle: "Otra ruta", estado: "ABIERTA" } });

    const r = await get(`/pedidos/${propio.id}`, a.token);
    expect(r.body).toMatchObject({
      incidencias: [
        { tipo: tipo.nombre, estado: "RESUELTA", creadaEn: expect.any(String) as string, resueltaEn: resueltaEn.toISOString(), notaResolucion: null },
        { tipo: tipo.nombre, estado: "RESUELTA", creadaEn: expect.any(String) as string, resueltaEn: resueltaEn.toISOString(), notaResolucion: "Se reprogramó" },
      ],
    });
    expect(JSON.stringify(r.body)).not.toContain("no estaba");
    expect(JSON.stringify(r.body)).not.toContain("Empresa B");
    expect(((await get(`/pedidos/${otraRuta.id}`, b.token)).body as { incidencias: object[] }).incidencias).toHaveLength(1);
  });
});
