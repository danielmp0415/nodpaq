import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { corteDe, parsearFecha } from "../src/lib/fechas.js";
import { cerrarRuta, cerrarRutasVencidas } from "../src/ruteo/cierre.service.js";
import { MAX_PUNTOS, proveedorHaversine, usarProveedor } from "../src/ruteo/distancias.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Ped = { id: number; estado: string; rutaId: number; precioCotizado: number };
type Resp = { pedido: Ped; evaluacion: { candidatas: object[] } };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let cedula = 0;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
});
afterEach(() => {
  usarProveedor(null);
  vi.restoreAllMocks();
});

async function flota(pesos: number[]) {
  const t = await crearTransportista(app);
  for (const capacidadPesoKg of pesos) {
    await crearCamion(app, t.token, { capacidadPesoKg });
    await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: `K${++cedula}`, licencia: "L" } });
  }
}

async function crear(extra: Record<string, unknown> = {}): Promise<Resp> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return r.body as Resp;
}

const paradasDe = (rutaId: number) => prisma.paradaRuta.findMany({ where: { pedido: { rutaId } }, orderBy: { orden: "asc" } });
const round2 = (n: number) => Math.round(n * 100) / 100;

describe("cerrarRuta", () => {
  it("asigna horas crecientes desde la primera recogida, emite facturas y programa los pedidos", async () => {
    await flota([10000]);
    const a = (await crear()).pedido;
    const b = (await crear(cercano)).pedido;
    await cerrarRuta(a.rutaId, new Date());

    const paradas = await paradasDe(a.rutaId);
    expect(paradas).toHaveLength(4);
    expect(paradas[0].horaEstimada!.getHours()).toBe(9); // inicio de la franja sugerida
    expect(paradas[0].horaEstimada!.getMinutes()).toBe(0);
    for (let i = 1; i < paradas.length; i++) expect(paradas[i].horaEstimada!.getTime()).toBeGreaterThan(paradas[i - 1].horaEstimada!.getTime());
    // RF-05.4: viaje de la matriz + MINUTOS_POR_PARADA entre la primera y la segunda parada.
    const punto = { lat: 18.48, lng: -69.965 };
    const segunda = paradas[1].tipo === "RECOGIDA" ? cercano.origen : cercano.destino;
    const viaje = (await proveedorHaversine.matriz([punto, segunda])).minutos[0][1];
    expect((paradas[1].horaEstimada!.getTime() - paradas[0].horaEstimada!.getTime()) / 60_000).toBeCloseTo(viaje + 20, 0);

    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    expect(ruta.estado).toBe("PROGRAMADA");
    expect(ruta.llegadaEstimada.getTime()).toBe(paradas[3].horaEstimada!.getTime() + 20 * 60_000);
    expect((await prisma.pedido.findMany()).every((p) => p.estado === "PROGRAMADO")).toBe(true);

    const facturas = await prisma.factura.findMany({ orderBy: { pedidoId: "asc" } });
    expect(facturas.map((f) => f.pedidoId)).toEqual([a.id, b.id]);
    // La factura sale con el precio vigente al cierre (a se recotizó cuando entró b).
    const vigentes = await prisma.pedido.findMany({ orderBy: { id: "asc" } });
    facturas.forEach((f, i) => {
      const subtotal = vigentes[i].precioCotizado!.toNumber();
      expect(f.estado).toBe("EMITIDA");
      expect(f.subtotal.toNumber()).toBe(subtotal);
      expect(f.itbis.toNumber()).toBe(round2(subtotal * 0.18));
      expect(f.total.toNumber()).toBe(round2(subtotal + round2(subtotal * 0.18)));
    });
  });

  it("es idempotente: la segunda llamada no cambia horas ni facturas", async () => {
    await flota([10000]);
    const a = (await crear()).pedido;
    const primera = new Date();
    expect(await cerrarRuta(a.rutaId, primera)).toBe(true);
    const horas = (await paradasDe(a.rutaId)).map((p) => p.horaEstimada);
    expect(await cerrarRuta(a.rutaId, new Date(primera.getTime() + 3_600_000))).toBe(false);
    expect((await paradasDe(a.rutaId)).map((p) => p.horaEstimada)).toEqual(horas);
    const facturas = await prisma.factura.findMany();
    expect(facturas).toHaveLength(1);
    expect(facturas[0].emitidaEn).toEqual(primera);
  });

  it("ruta inexistente: no hace nada", async () => {
    expect(await cerrarRuta(999, new Date())).toBe(false);
  });
});

describe("cierre por capacidad al crear el pedido", () => {
  it("pedido que llena ≥ 90% del camión cierra la ruta al crearse", async () => {
    await flota([1000]);
    const { pedido } = await crear({ pesoKg: 950 });
    expect(pedido.estado).toBe("PROGRAMADO");
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: pedido.rutaId } })).estado).toBe("PROGRAMADA");
    expect(await prisma.factura.count()).toBe(1);
  });

  it("ruta cerrada no recibe nuevos pedidos (el siguiente va a otra ruta)", async () => {
    await flota([1000]);
    const a = (await crear({ pesoKg: 950 })).pedido;
    await flota([10000]);
    const b = await crear({ pesoKg: 10 });
    expect(b.pedido.rutaId).not.toBe(a.rutaId);
    expect(b.evaluacion.candidatas).toEqual([]);
    expect(b.pedido.estado).toBe("ASIGNADO");
  });

  it("si el cierre falla, el pedido igual se crea (201) y la ruta queda ABIERTA", async () => {
    await flota([1000]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let llamadas = 0;
    usarProveedor({ matriz: (p) => (++llamadas === 1 ? proveedorHaversine.matriz(p) : Promise.reject(new Error("caído"))) });
    const { pedido } = await crear({ pesoKg: 950 });
    expect(pedido.estado).toBe("ASIGNADO");
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: pedido.rutaId } })).estado).toBe("ABIERTA");
    expect(error).toHaveBeenCalled();
  });
});

describe("cerrarRutasVencidas", () => {
  it("cierra solo las rutas con corte ≤ ahora", async () => {
    await flota([10000]);
    const f = (await crear()).pedido;
    const f1 = (await crear({ fechaRecogida: fechaEnDias(3) })).pedido;
    const corte = corteDe(parsearFecha(fechaEnDias(2)));
    expect(await cerrarRutasVencidas(new Date(corte.getTime() - 1))).toBe(0);
    expect(await cerrarRutasVencidas(corte)).toBe(1);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: f.rutaId } })).estado).toBe("PROGRAMADA");
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: f1.rutaId } })).estado).toBe("ABIERTA");
  });

  it("una ruta sin pedidos no se cierra ni se cuenta", async () => {
    await flota([10000]);
    const a = (await crear()).pedido;
    await prisma.paradaRuta.deleteMany();
    await prisma.pedido.update({ where: { id: a.id }, data: { rutaId: null } });
    const corte = corteDe(parsearFecha(fechaEnDias(2)));
    expect(await cerrarRutasVencidas(corte)).toBe(0);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).estado).toBe("ABIERTA");
    expect(await prisma.factura.count()).toBe(0);
  });

  it("si una ruta falla, registra el error y sigue con las demás", async () => {
    await flota([10000]);
    const f = (await crear()).pedido;
    const f1 = (await crear({ fechaRecogida: fechaEnDias(3) })).pedido;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let llamadas = 0;
    usarProveedor({ matriz: (p) => (++llamadas === 1 ? Promise.reject(new Error("caído")) : proveedorHaversine.matriz(p)) });
    expect(await cerrarRutasVencidas(corteDe(parsearFecha(fechaEnDias(3))))).toBe(1);
    expect(error).toHaveBeenCalledTimes(1);
    const estados = await prisma.ruta.findMany({ where: { id: { in: [f.rutaId, f1.rutaId] } }, orderBy: { id: "asc" } });
    expect(estados.map((r) => r.estado)).toEqual(["ABIERTA", "PROGRAMADA"]);
  });
});

describe("límite de puntos del proveedor", () => {
  it("una ruta con 12 pedidos se descarta y el pedido nuevo va a otra ruta", async () => {
    usarProveedor({
      matriz(puntos) {
        if (puntos.length > MAX_PUNTOS) return Promise.reject(new Error("más de 25 puntos"));
        return proveedorHaversine.matriz(puntos);
      },
    });
    await flota([100000, 100000]);
    const primero = (await crear()).pedido;
    for (let i = 1; i < 12; i++) expect((await crear()).pedido.rutaId).toBe(primero.rutaId);
    const r = await crear();
    expect(r.pedido.rutaId).not.toBe(primero.rutaId);
    expect(r.evaluacion.candidatas).toMatchObject([{ resultado: "DESCARTADA", motivo: "PARADAS" }]);
  });
});
