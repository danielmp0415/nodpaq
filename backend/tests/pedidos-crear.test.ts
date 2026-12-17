import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { AppError } from "../src/http/errores.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { parsearFecha } from "../src/lib/fechas.js";
import { aplicarPlan, planificar } from "../src/ruteo/consolidacion.service.js";
import { ventanasPedidas } from "../src/ruteo/horario.js";
import { proveedorHaversine, usarProveedor } from "../src/ruteo/distancias.js";
import { auth, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

const app = createApp();
const origen = { lat: 18.48, lng: -69.965 };
const destino = { lat: 18.555, lng: -69.9 };
const santiago = {
  origen: { direccion: "Autopista Duarte Km 3", provincia: "Santiago", lat: 19.45, lng: -70.69 },
  destino: { direccion: "Av. 27 de Febrero, Santiago", provincia: "Santiago", lat: 19.48, lng: -70.7 },
};

type PedidoResp = {
  id: number; estado: string; rutaId: number; precioCotizado: number; precioIndividual: number; ahorro: number;
  participacion: number; codigoEntrega: string; sucursal: { id: number }; creadoPor: { id: number };
  ventanaRecogida: { inicio: string; fin: string } | null; ventanaEntrega: { inicio: string; fin: string } | null; horaRecogidaEstimada: string | null;
  destinatario: { nombre: string; telefono: string; correo: string | null };
};
type Candidata = {
  opcion: number; resultado: string; motivo: string | null; deltaKm: number | null;
  costoInsercion: number | null; libreVolumenM3: number; librePesoKg: number;
};
type Resp = { pedido: PedidoResp; evaluacion: { candidatas: Candidata[]; rutaNueva: boolean; duracionMs: number }; error?: string };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
});
afterEach(() => {
  usarProveedor(null);
  vi.useRealTimers();
});

async function post(cuerpo: object, token = cliente.token) {
  const r = await request(app).post("/pedidos").set(auth(token)).send(cuerpo);
  return { status: r.status, body: r.body as Resp };
}

let cedula = 0;
// Un transportista aprobado con `n` camiones de 10000 kg / 30 m³ / 5000 por km y `n` conductores.
async function flota(n = 1) {
  const t = await crearTransportista(app);
  for (let i = 0; i < n; i++) {
    await crearCamion(app, t.token);
    await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: `CED${++cedula}`, licencia: "L" } });
  }
}

const kmDirecto = async () => (await proveedorHaversine.matriz([origen, destino])).km[0][1];
const paradas = (rutaId: number) =>
  prisma.paradaRuta.findMany({ where: { pedido: { rutaId } }, orderBy: { orden: "asc" }, select: { pedidoId: true, tipo: true, orden: true, horaEstimada: true } });

describe("POST /pedidos", () => {
  it("SEC-04: el precio, el estado y la sucursal que mande el cliente se ignoran", async () => {
    await flota();
    const r = await post(nuevoPedido({ precioCotizado: 1, precioIndividual: 1, estado: "ENTREGADO", rutaId: 999, sucursalId: 999 }));
    expect(r.status).toBe(201);
    expect(r.body.pedido).toMatchObject({ estado: "ASIGNADO", sucursal: { id: cliente.sucursalId } });
    expect(r.body.pedido.precioCotizado).toBeCloseTo((await kmDirecto()) * 5000, 2);
  });

  it("primer pedido crea ruta nueva y paga el 100% del costo", async () => {
    await flota();
    const r = await post(nuevoPedido({ descripcion: "Cajas" }));
    expect(r.status).toBe(201);
    const { pedido, evaluacion } = r.body;
    expect(pedido).toMatchObject({ estado: "ASIGNADO", rutaId: expect.any(Number) as number, participacion: 1, ahorro: 0 });
    const km = await kmDirecto();
    expect(pedido.precioCotizado).toBeCloseTo(km * 5000, 2);
    expect(pedido.precioIndividual).toBe(pedido.precioCotizado);
    expect(evaluacion).toEqual({ candidatas: [], rutaNueva: true, duracionMs: expect.any(Number) as number });

    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: pedido.rutaId } });
    expect(ruta).toMatchObject({ estado: "ABIERTA", origenProvincia: "Santo Domingo", destinoProvincia: "Santo Domingo" });
    expect(ruta.pesoOcupadoKg.toNumber()).toBe(1000);
    expect(ruta.volumenOcupadoM3.toNumber()).toBe(2);
    expect(ruta.costoTotal.toNumber()).toBe(pedido.precioCotizado);
    expect(ruta.tarifaKg.toNumber()).toBe(Math.round((pedido.precioCotizado / 1000) * 100) / 100);
    expect(ruta.distanciaTotalKm?.toNumber()).toBeCloseTo(km, 2);
    const salida = ruta.fechaSalida;
    expect(salida.getHours()).toBe(9); // sin hora elegida: la primera recogida al inicio de la franja sugerida
    expect(`${salida.getFullYear()}-${String(salida.getMonth() + 1).padStart(2, "0")}-${String(salida.getDate()).padStart(2, "0")}`).toBe(fechaEnDias(2));
    const minutos = (ruta.llegadaEstimada.getTime() - salida.getTime()) / 60_000;
    expect(minutos).toBeCloseTo((km / 50) * 60 + 2 * 20, 0);
    // La hora de cada parada se estima desde que entra el pedido (no solo al cerrar).
    expect(await paradas(pedido.rutaId)).toEqual([
      { pedidoId: pedido.id, tipo: "RECOGIDA", orden: 0, horaEstimada: salida },
      { pedidoId: pedido.id, tipo: "ENTREGA", orden: 1, horaEstimada: new Date(ruta.llegadaEstimada.getTime() - 20 * 60_000) },
    ]);
    // Sin horarios: la recogida en la franja de la jornada y sin ventana de entrega.
    expect([hhmm(pedido.ventanaRecogida!.inicio), hhmm(pedido.ventanaRecogida!.fin)]).toEqual(["09:00", "17:00"]);
    expect(pedido.ventanaEntrega).toBeNull();

    const fila = await prisma.pedido.findUniqueOrThrow({ where: { id: pedido.id } });
    expect(fila).toMatchObject({ estado: "ASIGNADO", descripcionCarga: "Cajas", origenProvincia: "Santo Domingo", bultos: 10 });
    expect(fila.fechaEntregaRequerida).toEqual(fila.fechaRecogida);
    expect(fila.distanciaCompartidaKm?.toNumber()).toBeCloseTo(km, 2);
    expect(fila.precioCotizado?.toNumber()).toBe(pedido.precioCotizado);
    expect(fila.precioIndividual?.toNumber()).toBe(pedido.precioIndividual);
  });

  it("segundo pedido en el camino, misma fecha → misma ruta y precio menor que solo", async () => {
    await flota();
    const a = (await post(nuevoPedido())).body.pedido;
    const r = await post(nuevoPedido({
      origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
      destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
    }));
    const { pedido: b, evaluacion } = r.body;
    expect(b.rutaId).toBe(a.rutaId);
    expect(b.precioCotizado).toBeLessThan(b.precioIndividual);
    expect(b.ahorro).toBe(Math.round((b.precioIndividual - b.precioCotizado) * 100) / 100);
    expect(evaluacion.rutaNueva).toBe(false);
    const [c] = evaluacion.candidatas;
    expect(evaluacion.candidatas).toHaveLength(1);
    expect(c).toEqual({ opcion: 1, resultado: "GANADORA", motivo: null, deltaKm: expect.any(Number) as number, costoInsercion: expect.any(Number) as number, librePesoKg: 9000, libreVolumenM3: 28 });
    expect(c.deltaKm).toBe(Math.round(c.deltaKm! * 100) / 100);
    expect(Math.abs(c.costoInsercion! - c.deltaKm! * 5000)).toBeLessThanOrEqual(25); // deltaKm va redondeado a 0.01 km
    expect((await paradas(a.rutaId)).map((p) => [p.pedidoId, p.tipo])).toEqual([
      [a.id, "RECOGIDA"], [b.id, "RECOGIDA"], [b.id, "ENTREGA"], [a.id, "ENTREGA"],
    ]);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    expect(ruta.pesoOcupadoKg.toNumber()).toBe(2000);
    // El primer pedido se recotiza: ahora comparte la ruta, así que paga menos y nunca más que solo.
    const primero = await prisma.pedido.findUniqueOrThrow({ where: { id: a.id } });
    expect(primero.precioCotizado!.toNumber()).toBeLessThan(a.precioCotizado);
    expect(primero.precioCotizado!.toNumber()).toBeLessThanOrEqual(primero.precioIndividual!.toNumber());
    // Los precios vigentes reparten el costo completo de la ruta.
    expect(primero.precioCotizado!.toNumber() + b.precioCotizado).toBeCloseTo(ruta.costoTotal.toNumber(), 1);
  });

  it("misma zona pero otra fecha → otra ruta", async () => {
    await flota();
    const a = (await post(nuevoPedido())).body.pedido;
    const r = await post(nuevoPedido({ fechaRecogida: fechaEnDias(3) }));
    expect(r.status).toBe(201);
    expect(r.body.pedido.rutaId).not.toBe(a.rutaId);
    expect(r.body.evaluacion.candidatas).toEqual([]);
  });

  it("desvío > MAX_DESVIO_KM (pedido en otra ciudad) → ruta nueva con otro camión", async () => {
    await flota(2);
    const a = (await post(nuevoPedido())).body.pedido;
    const r = await post(nuevoPedido(santiago));
    expect(r.body.pedido.rutaId).not.toBe(a.rutaId);
    expect(r.body.evaluacion.candidatas).toEqual([expect.objectContaining({ opcion: 1, resultado: "DESCARTADA", motivo: "DESVIO" })]);
    expect(r.body.evaluacion.candidatas[0].deltaKm).toBeGreaterThan(30);
    const rutas = await prisma.ruta.findMany({ orderBy: { id: "asc" } });
    expect(rutas[0].camionPlaca).not.toBe(rutas[1].camionPlaca);
    expect(rutas[1]).toMatchObject({ origenProvincia: "Santiago", destinoProvincia: "Santiago" });
  });

  it("pedido que no cabe en la ruta abierta → ruta nueva (por peso y por volumen)", async () => {
    await flota(3);
    const a = (await post(nuevoPedido({ pesoKg: 8000 }))).body.pedido;
    const b = await post(nuevoPedido({ pesoKg: 3000 }));
    expect(b.body.pedido.rutaId).not.toBe(a.rutaId);
    expect(b.body.evaluacion.candidatas).toEqual([
      { opcion: 1, resultado: "DESCARTADA", motivo: "CAPACIDAD_PESO", deltaKm: null, costoInsercion: null, librePesoKg: 2000, libreVolumenM3: 28 },
    ]);
    const c = await post(nuevoPedido({ pesoKg: 100, volumenM3: 29 }));
    expect(c.body.evaluacion.rutaNueva).toBe(true);
    expect(c.body.evaluacion.candidatas.map((x) => x.motivo)).toEqual(["CAPACIDAD_VOLUMEN", "CAPACIDAD_VOLUMEN"]);
  });

  it("sin camión disponible → 409 y no queda ningún Pedido en BD", async () => {
    const r = await post(nuevoPedido());
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("No hay un camión disponible con capacidad para este pedido en esa fecha");
    expect(await prisma.pedido.count()).toBe(0);
    expect(await prisma.ruta.count()).toBe(0);
  });

  it("dos pedidos simultáneos que no caben juntos → ninguna ruta excede capacidad", async () => {
    await flota(2);
    const [a, b] = await Promise.all([post(nuevoPedido({ pesoKg: 6000 })), post(nuevoPedido({ pesoKg: 6000 }))]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.pedido.rutaId).not.toBe(b.body.pedido.rutaId);
    const rutas = await prisma.ruta.findMany();
    expect(rutas.every((r) => r.pesoOcupadoKg.toNumber() <= 10000)).toBe(true);
    expect(rutas[0].camionPlaca).not.toBe(rutas[1].camionPlaca);
  });

  it("Google Maps falla → 502 y no se guarda pedido ni ruta", async () => {
    await flota();
    usarProveedor({ matriz: () => Promise.reject(new AppError(502, "Error consultando Google Maps")) });
    expect((await post(nuevoPedido())).status).toBe(502);
    expect(await prisma.pedido.count()).toBe(0);
    expect(await prisma.ruta.count()).toBe(0);
  });

  it("fecha pasada o ya cortada → 422; justo antes del corte se acepta", async () => {
    await flota();
    const hoy = new Date();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 18));
    // Token firmado con el reloj falso, para que no venza ni quede en el futuro.
    const { token } = await crearUsuario("CLIENTE", { clienteId: cliente.clienteId, sucursalId: cliente.sucursalId });
    const cortada = await post(nuevoPedido({ fechaRecogida: fechaEnDias(1) }), token);
    expect(cortada.status).toBe(422);
    expect(cortada.body.error).toBe("La fecha de recogida debe ser posterior al corte de las 18:00 del día anterior");
    expect((await post(nuevoPedido({ fechaRecogida: fechaEnDias(-1) }), token)).status).toBe(422);
    vi.setSystemTime(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 17, 59));
    expect((await post(nuevoPedido({ fechaRecogida: fechaEnDias(1) }), token)).status).toBe(201);
  });

  it("origen igual a destino → 422; datos fuera de rango → 400", async () => {
    const p = nuevoPedido();
    expect((await post({ ...p, destino: { ...p.destino, ...origen } })).status).toBe(422);
    expect((await post(nuevoPedido({ pesoKg: 0 }))).status).toBe(400);
    expect((await post(nuevoPedido({ volumenM3: -1 }))).status).toBe(400);
    expect((await post(nuevoPedido({ bultos: 1.5 }))).status).toBe(400);
    expect((await post(nuevoPedido({ fechaRecogida: "2027-02-30" }))).status).toBe(400);
    expect((await post(nuevoPedido({ fechaRecogida: "10/12/2027" }))).status).toBe(400);
    expect((await post({ ...p, origen: { ...p.origen, lat: 91 } })).status).toBe(400);
    expect((await post({ ...p, destino: { ...p.destino, direccion: " " } })).status).toBe(400);
    expect(await prisma.pedido.count()).toBe(0);
  });

  it("RF-02.8: quién recibe es obligatorio; el pedido lo devuelve", async () => {
    await flota();
    expect((await post(nuevoPedido({ destinatario: undefined }))).status).toBe(400);
    expect((await post(nuevoPedido({ destinatario: { nombre: "Ana", telefono: "abc" } }))).status).toBe(400);
    expect((await post(nuevoPedido({ destinatario: { nombre: "Ana", telefono: "8095550101", correo: "no-es-correo" } }))).status).toBe(400);
    const destinatario = { nombre: "Ana Pérez", telefono: "(809) 555-0101", correo: "ana@ejemplo.com" };
    const r = await post(nuevoPedido({ destinatario }));
    expect(r.status).toBe(201);
    expect(r.body.pedido.destinatario).toEqual(destinatario);
    const sinCorreo = await post(nuevoPedido());
    expect(sinCorreo.body.pedido.destinatario).toEqual({ nombre: "Ana Pérez", telefono: "809-555-0101", correo: null });
  });

  it("la cotización no exige el destinatario", async () => {
    await flota();
    const r = await request(app).post("/pedidos/cotizacion").set(auth(cliente.token)).send(nuevoPedido({ destinatario: undefined }));
    expect(r.status).toBe(200);
  });

  it("ADMIN_TRANSPORTISTA, CONDUCTOR o ADMIN_PLATAFORMA no pueden crear pedidos → 403", async () => {
    const t = await crearTransportista(app);
    const conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    for (const token of [t.token, conductor.token, admin.token]) expect((await post(nuevoPedido(), token)).status).toBe(403);
  });

  it("CLIENTE crea en su sucursal aunque envíe otro sucursalId", async () => {
    await flota();
    const norte = await crearSucursal(app, cliente.token, "Norte");
    const cl = await crearUsuario("CLIENTE", { clienteId: cliente.clienteId, sucursalId: norte.id });
    const r = await post(nuevoPedido({ sucursalId: cliente.sucursalId }), cl.token);
    expect(r.status).toBe(201);
    expect(r.body.pedido.sucursal).toEqual({ id: norte.id, nombre: "Norte" });
    expect(r.body.pedido.creadoPor).toEqual({ id: cl.id, nombre: "Usuario" });
  });

  it("usuario sin sucursal → 409", async () => {
    const cl = await crearUsuario("CLIENTE", { clienteId: cliente.clienteId });
    expect((await post(nuevoPedido(), cl.token)).status).toBe(409);
  });

  it("ADMIN_CLIENTE crea en su sucursal (la principal); guarda creadoPorId y un codigoEntrega de 6 dígitos", async () => {
    await flota();
    const { pedido } = (await post(nuevoPedido())).body;
    const admin = await prisma.usuarioCliente.findFirstOrThrow({ where: { empresaId: cliente.clienteId } });
    expect(pedido.sucursal).toEqual({ id: cliente.sucursalId, nombre: "Principal" });
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).creadoPorId).toBe(admin.id);
    expect(pedido.codigoEntrega).toMatch(/^\d{6}$/);
    expect(pedido.codigoEntrega).toBe(codigoEntrega(pedido.id));
  });

  it("la respuesta incluye la evaluación: ruta lejana DESCARTADA por DESVIO, la elegida GANADORA y otra VALIDA", async () => {
    await flota(3);
    const lejana = (await post(nuevoPedido(santiago))).body.pedido.rutaId;
    const llena = (await post(nuevoPedido({ pesoKg: 8000 }))).body.pedido.rutaId;
    const otra = await post(nuevoPedido({ pesoKg: 3000 }));
    expect(otra.body.evaluacion.candidatas.map((c) => c.motivo)).toEqual(["DESVIO", "CAPACIDAD_PESO"]);
    const { pedido, evaluacion } = (await post(nuevoPedido({ pesoKg: 500 }))).body;
    expect(evaluacion.rutaNueva).toBe(false);
    expect(evaluacion.candidatas).toEqual([
      expect.objectContaining({ opcion: 1, resultado: "DESCARTADA", motivo: "DESVIO" }),
      expect.objectContaining({ opcion: 2, resultado: "GANADORA", motivo: null, deltaKm: expect.any(Number) as number }),
      expect.objectContaining({ opcion: 3, resultado: "VALIDA", motivo: null }),
    ]);
    // No se exponen ids de rutas ajenas; la elegida es la del pedido.
    expect(evaluacion.candidatas.some((c) => "rutaId" in c)).toBe(false);
    expect([lejana, otra.body.pedido.rutaId]).not.toContain(pedido.rutaId);
    expect(pedido.rutaId).toBe(llena);
  });

  it("la ruta se cerró entre planificar y guardar → 409 y no cambia", async () => {
    await flota();
    const a = (await post(nuevoPedido())).body.pedido;
    const { origen: o, destino: d, pesoKg, volumenM3, fechaRecogida } = nuevoPedido({ pesoKg: 500 });
    const plan = await planificar({ origen: o, destino: d, pesoKg, volumenM3, fechaRecogida: parsearFecha(fechaRecogida), ventanas: ventanasPedidas(parsearFecha(fechaRecogida), {}) });
    expect(plan.rutaId).toBe(a.rutaId);
    await prisma.ruta.update({ where: { id: a.rutaId }, data: { estado: "PROGRAMADA" } });
    await expect(prisma.$transaction((tx) => aplicarPlan(tx, plan, a.id))).rejects.toMatchObject({ status: 409, message: "La ruta ya no admite pedidos" });
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).pesoOcupadoKg.toNumber()).toBe(1000);
  });

  it("pedido de la ruta sin coordenadas → 409 con mensaje claro", async () => {
    await flota();
    const a = (await post(nuevoPedido())).body.pedido;
    await prisma.pedido.update({ where: { id: a.id }, data: { origenLat: null } });
    const r = await post(nuevoPedido());
    expect(r.status).toBe(409);
    expect(r.body.error).toBe(`El pedido ${a.id} no tiene coordenadas; no se puede consolidar su ruta`);
  });
});

const hhmm = (iso: string | null) => {
  const d = new Date(iso!);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

describe("ventanas horarias", () => {
  it("RF-03.7: las cuatro horas opcionales se guardan como ventanas de recogida y de entrega", async () => {
    await flota();
    const horario = { recogidaDesde: "11:00", recogidaHasta: "14:00", entregaDesde: "13:00", entregaHasta: "18:00" };
    const { pedido } = (await post(nuevoPedido({ horario }))).body;
    expect(hhmm(pedido.horaRecogidaEstimada)).toBe("11:00");
    expect([hhmm(pedido.ventanaRecogida!.inicio), hhmm(pedido.ventanaRecogida!.fin)]).toEqual(["11:00", "14:00"]);
    expect([hhmm(pedido.ventanaEntrega!.inicio), hhmm(pedido.ventanaEntrega!.fin)]).toEqual(["13:00", "18:00"]);
    const entrega = await prisma.paradaRuta.findUniqueOrThrow({ where: { pedidoId_tipo: { pedidoId: pedido.id, tipo: "ENTREGA" } } });
    expect(hhmm(entrega.horaEstimada!.toISOString())).toBe("13:00"); // llega antes y espera el inicio de la entrega
  });

  it("ventanas imposibles → 400 sin cotizar; hora inválida → 400; si ni sola llega antes de las 22:00 → 422", async () => {
    await flota();
    const imposible = await post(nuevoPedido({ horario: { recogidaDesde: "11:00", entregaHasta: "10:00" } }));
    expect(imposible.status).toBe(400);
    expect(imposible.body.error).toBe("La entrega no puede terminar antes de que empiece la recogida");
    const corta = await post(nuevoPedido({ horario: { recogidaDesde: "10:00", recogidaHasta: "10:30" } }));
    expect(corta.body.error).toBe("La ventana de recogida debe durar al menos 1 hora");
    expect((await request(app).post("/pedidos/cotizacion").set(auth(cliente.token)).send(nuevoPedido({ horario: { entregaDesde: "15:00", entregaHasta: "15:30" } }))).status).toBe(400);
    expect((await post(nuevoPedido({ horario: { recogidaDesde: "25:00" } }))).status).toBe(400);
    const viejo = (await post(nuevoPedido({ horaRecogida: "10:00" }))).body.pedido; // el campo anterior ya no existe: se ignora
    expect([hhmm(viejo.ventanaRecogida!.inicio), hhmm(viejo.ventanaRecogida!.fin)]).toEqual(["09:00", "17:00"]);
    const tarde = await post(nuevoPedido({ horario: { recogidaDesde: "21:30", recogidaHasta: "23:00" } }));
    expect(tarde.status).toBe(422);
    expect(tarde.body.error).toBe("Con esos horarios la entrega terminaría después de las 22:00");
    expect(await prisma.ruta.count()).toBe(1);
  });

  it("un pedido con ventana de entrega no cabe donde otro sin ella sí (HORARIO)", async () => {
    await flota(2);
    const cercano = {
      origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
      destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.5, lng: -69.94 },
    };
    // Recoger y entregar entre las 9 y las 10: dos pedidos así no caben en un camión (4 paradas de 20 min).
    const apretado = { recogidaDesde: "09:00", recogidaHasta: "10:00", entregaDesde: "09:00", entregaHasta: "10:00" };
    const a = (await post(nuevoPedido({ horario: apretado }))).body.pedido;
    const conVentana = (await post(nuevoPedido({ ...cercano, horario: apretado }))).body;
    expect(conVentana.evaluacion.candidatas.map((c) => c.motivo)).toEqual(["HORARIO"]);
    expect(conVentana.pedido.rutaId).not.toBe(a.rutaId);
    const sinVentana = (await post(nuevoPedido(cercano))).body;
    expect(sinVentana.evaluacion.rutaNueva).toBe(false);
  });

  it("POST /pedidos/cotizacion devuelve hora sugerida, ventana y precio sin guardar nada", async () => {
    await flota();
    const r = await request(app).post("/pedidos/cotizacion").set(auth(cliente.token)).send(nuevoPedido());
    expect(r.status).toBe(200);
    const c = r.body as { precio: number; precioIndividual: number; rutaNueva: boolean; horaRecogida: string; ventana: { inicio: string; fin: string }; ventanaEntrega: null };
    expect(c.rutaNueva).toBe(true);
    expect(c.precio).toBe(c.precioIndividual);
    expect(hhmm(c.horaRecogida)).toBe("09:00");
    expect([hhmm(c.ventana.inicio), hhmm(c.ventana.fin)]).toEqual(["09:00", "17:00"]);
    expect(c.ventanaEntrega).toBeNull();
    expect(await prisma.pedido.count()).toBe(0);
    expect(await prisma.ruta.count()).toBe(0);
  });

  it("POST /pedidos/cotizacion solo para clientes y valida los datos", async () => {
    const t = await crearTransportista(app);
    expect((await request(app).post("/pedidos/cotizacion").set(auth(t.token)).send(nuevoPedido())).status).toBe(403);
    expect((await request(app).post("/pedidos/cotizacion").set(auth(cliente.token)).send({})).status).toBe(400);
  });

  it("POST /pedidos/cotizacion tiene tope por empresa (30 cada 15 min, compartido entre sus usuarios)", async () => {
    const cotizar = (token: string) => request(app).post("/pedidos/cotizacion").set(auth(token)).send({});
    const operador = await crearUsuario("CLIENTE", { clienteId: cliente.clienteId });
    for (let i = 0; i < 29; i++) expect((await cotizar(cliente.token)).status).toBe(400);
    expect((await cotizar(operador.token)).status).toBe(400);
    expect((await cotizar(operador.token)).status).toBe(429);
    const otra = await crearEmpresa(app);
    expect((await cotizar(otra.token)).status).toBe(400);
  });
});
