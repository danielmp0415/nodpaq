import type { Prisma, Ruta } from "@prisma/client";
import { prisma } from "../db.js";
import { camionesPorPlaca, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { conductoresPorId, type ConductorRuta } from "../core/camiones/conductores.service.js";
import type { EstadoPedido, EstadoRuta } from "../core/estados.js";
import { contactosDePedidos, datosRuteo, pedidosDeRutas, type ContactoPedido, type DatosRuteoPedido } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { aHoraLocal, diaLocal, fechaLocal, parsearFecha } from "../lib/fechas.js";

export type ParadaPlan = {
  orden: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; lat: number; lng: number; direccion: string; horaEstimada: Date | null;
};
// `cargas` lleva el pedidoId solo dentro del servidor: la capa HTTP lo cambia por una etiqueta.
export type Ocupacion = {
  capacidadPesoKg: number; capacidadVolumenM3: number; cargas: { pedidoId: number; pesoKg: number; volumenM3: number }[];
};
export type PlanDeRuta = { rutaId: number; estado: EstadoRuta; distanciaTotalKm: number; paradas: ParadaPlan[]; ocupacion: Ocupacion };

/** Hora estimada de recogida de cada pedido (null si aún no se calcula). */
export async function horasDeRecogida(ids: number[]): Promise<Map<number, Date | null>> {
  const filas = await prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids }, tipo: "RECOGIDA" }, select: { pedidoId: true, horaEstimada: true } });
  return new Map(filas.map((f) => [f.pedidoId, f.horaEstimada]));
}

type PlanYCamion = { plan: PlanDeRuta; camion: CamionRuteo };
type FilaParada = { pedidoId: number; tipo: string; orden: number; horaEstimada: Date | null };
type Lote = { porId: Map<number, DatosRuteoPedido>; paradas: Map<number, FilaParada[]>; camiones: Map<string, CamionRuteo> };

function armarPlan(ruta: Ruta, lote: Lote): PlanYCamion {
  const camion = lote.camiones.get(ruta.camionPlaca)!;
  const paradas = (lote.paradas.get(ruta.id) ?? []).map((f): ParadaPlan => {
    const d = lote.porId.get(f.pedidoId)!;
    const tipo = f.tipo === "ENTREGA" ? "ENTREGA" : "RECOGIDA";
    const punto = tipo === "ENTREGA" ? d.destino : d.origen;
    return { orden: f.orden, tipo, pedidoId: f.pedidoId, lat: punto.lat, lng: punto.lng, direccion: punto.direccion, horaEstimada: f.horaEstimada };
  });
  const cargas = paradas
    .filter((p) => p.tipo === "RECOGIDA")
    .map((p) => ({ pedidoId: p.pedidoId, pesoKg: lote.porId.get(p.pedidoId)!.pesoKg, volumenM3: lote.porId.get(p.pedidoId)!.volumenM3 }));
  const plan: PlanDeRuta = {
    rutaId: ruta.id, estado: ruta.estado as EstadoRuta, distanciaTotalKm: ruta.distanciaTotalKm?.toNumber() ?? 0, paradas,
    ocupacion: { capacidadPesoKg: camion.capacidadPesoKg, capacidadVolumenM3: camion.capacidadVolumenM3, cargas },
  };
  return { plan, camion };
}

/** Planes de varias rutas con un número fijo de consultas, sin importar cuántas rutas sean. */
async function cargarPlanes(rutas: Ruta[]): Promise<PlanYCamion[]> {
  const porRuta = await pedidosDeRutas(rutas.map((r) => r.id));
  const rutaDe = new Map([...porRuta].flatMap(([rutaId, ids]) => ids.map((id): [number, number] => [id, rutaId])));
  const ids = [...rutaDe.keys()];
  const [datos, filas, camiones] = await Promise.all([
    datosRuteo(ids),
    prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids } }, orderBy: { orden: "asc" } }),
    camionesPorPlaca(rutas.map((r) => r.camionPlaca)),
  ]);
  const paradas = new Map<number, FilaParada[]>();
  for (const f of filas) {
    const rutaId = rutaDe.get(f.pedidoId)!;
    paradas.set(rutaId, [...(paradas.get(rutaId) ?? []), f]);
  }
  const lote: Lote = { porId: new Map(datos.map((d) => [d.id, d])), paradas, camiones };
  return rutas.map((r) => armarPlan(r, lote));
}

export async function planDeRuta(rutaId: number): Promise<PlanDeRuta> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  return (await cargarPlanes([ruta]))[0].plan;
}

export type ParadaRutaDTO = ParadaPlan & { pesoKg: number; volumenM3: number; estadoPedido: EstadoPedido; contacto: ContactoPedido["contacto"] };
export type RutaDTO = {
  id: number; estado: EstadoRuta; fechaRecogida: string; placa: string; conductor: ConductorRuta | null;
  distanciaTotalKm: number; costoPorKm?: number; costoTotal?: number; horaSalida: string;
  capacidadPesoKg: number; capacidadVolumenM3: number; paradas: ParadaRutaDTO[];
};
type Extras = { contactos: Map<number, ContactoPedido>; conductores: Map<number, ConductorRuta> };

function aRutaDTO(ruta: Ruta, { plan, camion }: PlanYCamion, extras: Extras): RutaDTO {
  const cargas = new Map(plan.ocupacion.cargas.map((c) => [c.pedidoId, c]));
  const paradas = plan.paradas.map((p): ParadaRutaDTO => {
    const { estado, contacto } = extras.contactos.get(p.pedidoId)!;
    const { pesoKg, volumenM3 } = cargas.get(p.pedidoId)!;
    return { ...p, pesoKg, volumenM3, estadoPedido: estado, contacto };
  });
  return {
    id: ruta.id, estado: plan.estado, fechaRecogida: fechaLocal(ruta.fechaSalida), placa: ruta.camionPlaca,
    conductor: extras.conductores.get(ruta.conductorId) ?? null, distanciaTotalKm: plan.distanciaTotalKm,
    costoPorKm: camion.costoPorKm, costoTotal: ruta.costoTotal.toNumber(), horaSalida: ruta.fechaSalida.toISOString(),
    capacidadPesoKg: camion.capacidadPesoKg, capacidadVolumenM3: camion.capacidadVolumenM3, paradas,
  };
}

export async function rutasDTO(rutas: Ruta[]): Promise<RutaDTO[]> {
  const planes = await cargarPlanes(rutas);
  const ids = planes.flatMap((p) => p.plan.ocupacion.cargas.map((c) => c.pedidoId));
  const [contactos, conductores] = await Promise.all([contactosDePedidos(ids), conductoresPorId(rutas.map((r) => r.conductorId))]);
  return rutas.map((r, i) => aRutaDTO(r, planes[i], { contactos, conductores }));
}

/** Rutas que deja ver `filtro` (de `rutasVisibles`), opcionalmente solo las del día local `fecha` (YYYY-MM-DD). */
export async function listarRutas(filtro: Prisma.RutaWhereInput, fecha?: string): Promise<RutaDTO[]> {
  const delDia: Prisma.RutaWhereInput = fecha === undefined ? {} : { fechaSalida: diaLocal(aHoraLocal(parsearFecha(fecha), 0)) };
  const rutas = await prisma.ruta.findMany({ where: { AND: [filtro, delDia] }, orderBy: [{ fechaSalida: "asc" }, { id: "asc" }] });
  return rutasDTO(rutas);
}

export type FacturaRuteo = {
  numero: string; emitidaEn: Date; subtotal: number; itbis: number; total: number;
  ruta: { id: number; placa: string; fechaRecogida: string }; costoRuta: number;
};

/** La factura del pedido y los datos de su ruta; 409 si la ruta aún no cierra. */
export async function facturaDePedido(pedidoId: number, rutaId: number | null): Promise<FacturaRuteo> {
  const [f, ruta] = await Promise.all([
    prisma.factura.findUnique({ where: { pedidoId } }),
    rutaId === null ? null : prisma.ruta.findUnique({ where: { id: rutaId } }),
  ]);
  if (!f || !ruta) throw new AppError(409, "La factura se emite cuando la ruta cierra");
  return {
    numero: `REC-${String(f.id).padStart(4, "0")}`, emitidaEn: f.emitidaEn,
    subtotal: f.subtotal.toNumber(), itbis: f.itbis.toNumber(), total: f.total.toNumber(),
    ruta: { id: ruta.id, placa: ruta.camionPlaca, fechaRecogida: fechaLocal(ruta.fechaSalida) }, costoRuta: ruta.costoTotal.toNumber(),
  };
}
