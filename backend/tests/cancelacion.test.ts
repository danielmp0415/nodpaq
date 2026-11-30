import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { cargoCancelacion, porcentajeCancelacion } from "../src/core/pedidos/cancelacion.js";
import { parsearFecha } from "../src/lib/fechas.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

describe("porcentajeCancelacion", () => {
  const p = (horasHastaRecogida: number, rutaIniciada = false) => porcentajeCancelacion({ horasHastaRecogida, rutaIniciada, recogido: false });
  it.each([
    [100, 0], [72.01, 0], [72, 0.1], [48.01, 0.1], [48, 0.2], [24.01, 0.2], [24, 0.3], [12.01, 0.3], [12, 0.4], [1, 0.4], [-2, 0.4],
  ])("faltando %d h cobra %d", (horas, esperado) => expect(p(horas)).toBe(esperado));

  it("con la ruta iniciada cobra 85 % aunque falten más de 12 h; recogido no se puede", () => {
    expect(p(14, true)).toBe(0.85);
    expect(porcentajeCancelacion({ horasHastaRecogida: 5, rutaIniciada: true, recogido: true })).toBeNull();
  });

  it("cargoCancelacion: sin hora estimada usa el inicio de la franja; fuera de ASIGNADO/PROGRAMADO es null", () => {
    const fechaRecogida = parsearFecha("2026-12-10");
    const ahora = new Date(2026, 11, 9, 9); // 24 h antes de las 9:00
    expect(cargoCancelacion({ estado: "ASIGNADO", precio: 1000, fechaRecogida, rutaIniciada: false }, ahora)).toEqual({ porcentaje: 0.3, monto: 300 });
    expect(cargoCancelacion({ estado: "EN_TRANSITO", precio: 1000, fechaRecogida, rutaIniciada: false }, ahora)).toBeNull();
  });
});

const app = createApp();
type Pedido = { id: number; rutaId: number; precioCotizado: number; precioIndividual: number; cargoCancelacion: { porcentaje: number; monto: number } | null };
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
});

async function crear(extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}
const cancelar = (id: number, token = cliente.token) => request(app).post(`/pedidos/${id}/cancelar`).set(auth(token));
const pedido = (id: number) => prisma.pedido.findUniqueOrThrow({ where: { id } });
const paradasDe = (id: number) => prisma.paradaRuta.count({ where: { pedidoId: id } });

describe("POST /pedidos/:id/cancelar", () => {
  it("ruta abierta con más de 72 h: gratis, sale de la ruta y el otro pedido se recotiza", async () => {
    const lejos = { fechaRecogida: fechaEnDias(6) };
    const a = await crear(lejos);
    const b = await crear({ ...cercano, ...lejos });
    expect((await pedido(a.id)).precioCotizado!.toNumber()).toBeLessThan(a.precioIndividual);
    const r = await cancelar(b.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ cargo: { porcentaje: 0, monto: 0 }, pedido: { id: b.id, estado: "CANCELADO", rutaId: null, cargoCancelacion: null } });
    expect(await paradasDe(b.id)).toBe(0);
    expect(await prisma.factura.count()).toBe(0);
    // `a` vuelve a ir solo: paga su envío individual y la ruta sigue abierta solo con él.
    const filaA = await pedido(a.id);
    expect(filaA.precioCotizado!.toNumber()).toBe(filaA.precioIndividual!.toNumber());
    expect(await paradasDe(a.id)).toBe(2);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    expect(ruta).toMatchObject({ estado: "ABIERTA" });
    expect(ruta.pesoOcupadoKg.toNumber()).toBe(1000);
  });

  it("el único pedido de la ruta: la ruta queda CANCELADA y el camión vuelve a estar libre ese día", async () => {
    const a = await crear();
    await cancelar(a.id).expect(200);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).estado).toBe("CANCELADA");
    const c = await crear(); // con un solo camión: si siguiera ocupado sería 409
    expect(c.rutaId).not.toBe(a.rutaId);
    const rutas = await request(app).get("/rutas").set(auth(conductor));
    expect((rutas.body as { id: number }[]).map((x) => x.id)).not.toContain(a.rutaId);
  });

  it("ruta cerrada: cobra el cargo según las horas que faltan y las facturas de los demás no cambian", async () => {
    const a = await crear();
    const b = await crear(cercano);
    await cerrarRuta(a.rutaId, new Date());
    const facturaA = await prisma.factura.findUniqueOrThrow({ where: { pedidoId: a.id } });
    const { cargoCancelacion: esperado } = (await request(app).get(`/pedidos/${b.id}`).set(auth(cliente.token))).body as Pedido;
    expect([0.1, 0.2]).toContain(esperado!.porcentaje); // la recogida es pasado mañana: entre 24 y 72 h
    const r = await cancelar(b.id);
    expect(r.body).toMatchObject({ cargo: esperado! });
    const facturaB = await prisma.factura.findUniqueOrThrow({ where: { pedidoId: b.id } });
    expect(facturaB.subtotal.toNumber()).toBe(esperado!.monto);
    expect(facturaB.estado).toBe("PAGADA");
    expect(await prisma.factura.findUniqueOrThrow({ where: { pedidoId: a.id } })).toEqual(facturaA);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).estado).toBe("PROGRAMADA");
    expect(await paradasDe(b.id)).toBe(0);
    const recibo = await request(app).get(`/pedidos/${b.id}/factura`).set(auth(cliente.token));
    expect(recibo.body).toMatchObject({ ruta: null, estado: "PAGADA", desglose: { precio: esperado!.monto } });
  });

  it("con la ruta iniciada y la carga sin recoger cobra 85 %; recogida ya no se puede cancelar", async () => {
    const a = await crear();
    const b = await crear(cercano);
    await cerrarRuta(a.rutaId, new Date());
    await request(app).post(`/pedidos/${a.id}/recogida`).set(auth(conductor)).expect(204);
    const precioB = (await pedido(b.id)).precioCotizado!.toNumber();
    const r = await cancelar(b.id);
    expect(r.body).toMatchObject({ cargo: { porcentaje: 0.85, monto: Math.round(precioB * 85) / 100 } });
    const recogido = await cancelar(a.id);
    expect(recogido.status).toBe(409);
    expect(recogido.body).toEqual({ error: "La carga ya fue recogida: el pedido no se puede cancelar" });
  });

  it("si la pasarela falla el cargo queda PENDIENTE_PAGO; ya cancelado → 409; ajeno → 404; transporte → 403", async () => {
    const a = await crear();
    await cerrarRuta(a.rutaId, new Date());
    const { pasarelaSimulada, usarPasarela } = await import("../src/pagos/pasarela.js");
    usarPasarela({ ...pasarelaSimulada, cobrar: () => Promise.resolve({ aprobado: false, referencia: "NO" }) });
    try {
      await cancelar(a.id).expect(200);
    } finally {
      usarPasarela(null);
    }
    expect((await prisma.factura.findUniqueOrThrow({ where: { pedidoId: a.id } })).estado).toBe("PENDIENTE_PAGO");
    expect((await cancelar(a.id)).body).toEqual({ error: "El pedido ya está cancelado" });
    const otra = await crearEmpresa(app);
    expect((await cancelar(a.id, otra.token)).status).toBe(404);
    expect((await cancelar(a.id, conductor)).status).toBe(403);
  });

  it("el panel de la empresa no cuenta el cancelado como activo ni como gasto", async () => {
    const a = await crear();
    await cancelar(a.id).expect(200);
    const panel = await request(app).get("/panel/empresa").set(auth(cliente.token));
    expect(panel.body).toMatchObject({ pedidosActivos: 0, gastoMes: 0 });
  });
});
