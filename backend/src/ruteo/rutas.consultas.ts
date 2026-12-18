import type { Prisma, Ruta } from "@prisma/client";
import { prisma } from "../db.js";
import { camionesPorPlaca, transportistasDeCamiones, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { conductoresPorId, type ConductorRuta } from "../core/camiones/conductores.service.js";
import { EstadoRuta, rutaVigente, type EstadoPedido } from "../core/estados.js";
import {
  contactosDePedidos, datosRuteo, preciosDeRutas, pedidosDeRuta, pedidosDeRutas, recibidosDePedidos, rutasDePedidos, type ContactoPedido, type DatosRuteoPedido,
} from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { repartir } from "../pagos/comision.js";
import { aHoraLocal, diaLocal, fechaLocal, parsearFecha } from "../lib/fechas.js";
import { claveMes, rangoDeMes } from "../lib/meses.js";
import { tipoParada, type TipoParada } from "./insercion.js";
import { estadoOperativo, type Progreso } from "./progreso.js";
import { olvidarPosicion } from "./seguimiento.js";
import { rutasConRechazo } from "./rechazo.service.js";
import { estaAtrasada } from "./atrasos.service.js";

export type ParadaPlan = {
  orden: number; tipo: TipoParada; pedidoId: number; lat: number; lng: number; direccion: string; horaEstimada: Date | null;
  completadaEn: string | null;
};
// `cargas` lleva el pedidoId solo dentro del servidor: la capa HTTP lo cambia por una etiqueta.
export type Ocupacion = {
  capacidadPesoKg: number; capacidadVolumenM3: number; cargas: { pedidoId: number; pesoKg: number; volumenM3: number }[];
};
export type { TipoParada };
export type PlanDeRuta = Progreso & { rutaId: number; estado: EstadoRuta; distanciaTotalKm: number; paradas: ParadaPlan[]; ocupacion: Ocupacion };

/** Hora estimada de recogida (null si aún no se calcula) y hora real (null si aún no se recoge) de cada pedido. */
export async function horasDeParadas(ids: number[], tipo: TipoParada): Promise<Map<number, { estimada: Date | null; real: Date | null }>> {
  const filas = await prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids }, tipo } });
  return new Map(filas.map((f) => [f.pedidoId, { estimada: f.horaEstimada, real: f.horaReal }]));
}
export const horasDeRecogida = (ids: number[]) => horasDeParadas(ids, "RECOGIDA");

type PlanYCamion = { plan: PlanDeRuta; camion: CamionRuteo };
type FilaParada = { pedidoId: number; tipo: string; orden: number; horaEstimada: Date | null; horaReal: Date | null };
type Lote = { porId: Map<number, DatosRuteoPedido>; paradas: Map<number, FilaParada[]>; camiones: Map<string, CamionRuteo> };

function armarPlan(ruta: Ruta, lote: Lote): PlanYCamion {
  const camion = lote.camiones.get(ruta.camionPlaca)!;
  const paradas = (lote.paradas.get(ruta.id) ?? []).map((f): ParadaPlan => {
    const d = lote.porId.get(f.pedidoId)!;
    const tipo = tipoParada(f.tipo);
    const punto = tipo === "ENTREGA" ? d.destino : d.origen; // la devolución vuelve al origen
    return { orden: f.orden, tipo, pedidoId: f.pedidoId, lat: punto.lat, lng: punto.lng, direccion: punto.direccion, horaEstimada: f.horaEstimada,
      completadaEn: f.horaReal?.toISOString() ?? null };
  });
  const cargas = paradas
    .filter((p) => p.tipo === "RECOGIDA")
    .map((p) => ({ pedidoId: p.pedidoId, pesoKg: lote.porId.get(p.pedidoId)!.pesoKg, volumenM3: lote.porId.get(p.pedidoId)!.volumenM3 }));
  const estado = ruta.estado as EstadoRuta;
  const plan: PlanDeRuta = {
    ...estadoOperativo(estado, paradas), rutaId: ruta.id, estado, distanciaTotalKm: ruta.distanciaTotalKm?.toNumber() ?? 0, paradas,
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

// recibidoPor: quién firmó la entrega (solo en paradas ENTREGA ya hechas).
export type ParadaRutaDTO = ParadaPlan & {
  pesoKg: number; volumenM3: number; bultos: number; estadoPedido: EstadoPedido; empresaId: number; contacto: ContactoPedido["recogida"]; recibidoPor: string | null;
};
export type RutaDTO = Progreso & {
  id: number; estado: EstadoRuta; fechaRecogida: string; placa: string; conductor: ConductorRuta | null; transportista: { id: number; nombre: string };
  distanciaTotalKm: number; costoPorKm?: number; costoTotal?: number; netoEstimado?: number | null; atrasada: boolean; rechazoPendiente: boolean; horaSalida: string;
  capacidadPesoKg: number; capacidadVolumenM3: number; paradas: ParadaRutaDTO[];
};
type Extras = {
  contactos: Map<number, ContactoPedido>; conductores: Map<number, ConductorRuta>; recibidos: Map<number, string>; transportistas: Map<string, string>;
  brutos: Map<number, number>;
  rechazos: Set<number>;
};
const sinCorreo = (c: ConductorRuta | undefined): ConductorRuta | null => (c ? { nombre: c.nombre, telefono: c.telefono } : null);

// Completada ya tiene liquidación: el neto real está ahí.
const netoEstimado = (ruta: Ruta, brutos: Map<number, number>) =>
  ruta.estado === EstadoRuta.COMPLETADA ? null : repartir(brutos.get(ruta.id) ?? 0).neto;

function aRutaDTO(ruta: Ruta, { plan, camion }: PlanYCamion, extras: Extras): RutaDTO {
  const cargas = new Map(plan.ocupacion.cargas.map((c) => [c.pedidoId, c]));
  const paradas = plan.paradas.map((p): ParadaRutaDTO => {
    const { estado, bultos, empresaId, ...contactos } = extras.contactos.get(p.pedidoId)!;
    const contacto = p.tipo === "ENTREGA" ? contactos.entrega : contactos.recogida;
    const { pesoKg, volumenM3 } = cargas.get(p.pedidoId)!;
    const recibidoPor = p.tipo === "ENTREGA" ? extras.recibidos.get(p.pedidoId) ?? null : null;
    return { ...p, pesoKg, volumenM3, bultos, estadoPedido: estado, empresaId, contacto, recibidoPor };
  });
  return {
    id: ruta.id, estado: plan.estado, estadoOperativo: plan.estadoOperativo, progreso: plan.progreso, fechaRecogida: fechaLocal(ruta.fechaSalida), placa: ruta.camionPlaca,
    conductor: sinCorreo(extras.conductores.get(ruta.conductorId)),
    transportista: { id: camion.transportistaId, nombre: extras.transportistas.get(ruta.camionPlaca) ?? "" }, distanciaTotalKm: plan.distanciaTotalKm,
    costoPorKm: camion.costoPorKm, costoTotal: ruta.costoTotal.toNumber(), netoEstimado: netoEstimado(ruta, extras.brutos), atrasada: estaAtrasada(ruta), rechazoPendiente: extras.rechazos.has(ruta.id), horaSalida: ruta.fechaSalida.toISOString(),
    capacidadPesoKg: camion.capacidadPesoKg, capacidadVolumenM3: camion.capacidadVolumenM3, paradas,
  };
}

export async function rutasDTO(rutas: Ruta[]): Promise<RutaDTO[]> {
  const planes = await cargarPlanes(rutas);
  const ids = planes.flatMap((p) => p.plan.ocupacion.cargas.map((c) => c.pedidoId));
  const [contactos, conductores, recibidos, transportistas, brutos, rechazos] = await Promise.all([
    contactosDePedidos(ids), conductoresPorId(rutas.map((r) => r.conductorId)), recibidosDePedidos(ids),
    transportistasDeCamiones(rutas.map((r) => r.camionPlaca)), preciosDeRutas(rutas.map((r) => r.id)), rutasConRechazo(rutas.map((r) => r.id)),
  ]);
  return rutas.map((r, i) => aRutaDTO(r, planes[i], { contactos, conductores, recibidos, transportistas, brutos, rechazos }));
}

/** Rutas que deja ver `filtro` (de `rutasVisibles`), opcionalmente solo las del día local `fecha` (YYYY-MM-DD). */
export async function listarRutas(filtro: Prisma.RutaWhereInput, fecha?: string): Promise<RutaDTO[]> {
  const delDia: Prisma.RutaWhereInput = fecha === undefined ? {} : { fechaSalida: diaLocal(aHoraLocal(parsearFecha(fecha), 0)) };
  const rutas = await prisma.ruta.findMany({ where: { AND: [filtro, delDia, rutaVigente] }, orderBy: [{ fechaSalida: "asc" }, { id: "asc" }] });
  return rutasDTO(rutas);
}

/** La ruta del pedido si la deja ver `filtro` (de `rutasVisibles`); null si no tiene ruta o no es visible. */
export async function rutaDePedidoVisible(pedidoId: number, filtro: Prisma.RutaWhereInput): Promise<Ruta | null> {
  const rutaId = (await rutasDePedidos([pedidoId])).get(pedidoId);
  if (rutaId === undefined) return null;
  return prisma.ruta.findFirst({ where: { AND: [{ id: rutaId }, filtro] } });
}

type ParadaHecha = { rutaId: number; pedidoId: number; tipo: TipoParada };

/** Dentro de la transacción de Core: marca la parada hecha y pasa la ruta a EN_CURSO o, si ya no quedan paradas, a COMPLETADA. */
export async function completarParada(tx: Prisma.TransactionClient, { rutaId, pedidoId, tipo }: ParadaHecha, ahora: Date): Promise<void> {
  await tx.paradaRuta.update({ where: { pedidoId_tipo: { pedidoId, tipo } }, data: { horaReal: ahora } });
  // Este updateMany toma el bloqueo de la fila de la ruta hasta el commit: si otra transacción completa una parada
  // de la misma ruta a la vez, espera aquí y su conteo de pendientes (siguiente sentencia) ya ve la hora real de esta.
  const enCurso = [EstadoRuta.PROGRAMADA, EstadoRuta.EN_CURSO];
  await tx.ruta.updateMany({ where: { id: rutaId, estado: { in: enCurso } }, data: { estado: EstadoRuta.EN_CURSO } });
  await completarSiTermino(tx, rutaId, ahora);
}

/** Pasa la ruta a COMPLETADA si ya no quedan paradas. Quien llama ya actualizó la fila de la ruta en `tx` (su bloqueo). */
export async function completarSiTermino(tx: Prisma.TransactionClient, rutaId: number, ahora: Date): Promise<void> {
  const paradas = { pedidoId: { in: await pedidosDeRuta(rutaId, tx) } };
  if ((await tx.paradaRuta.count({ where: { ...paradas, horaReal: null } })) > 0) return;
  // La parada más tardía y no la última en llegar: las confirmadas sin señal llegan después con su hora real.
  const { _max } = await tx.paradaRuta.aggregate({ where: paradas, _max: { horaReal: true } });
  await tx.ruta.update({ where: { id: rutaId }, data: { estado: EstadoRuta.COMPLETADA, llegadaReal: _max.horaReal ?? ahora } });
  await olvidarPosicion(tx, rutaId);
}

export type FacturaRuteo = {
  id: number; numero: string; ncf: string | null; emitidaEn: Date; subtotal: number; itbis: number; total: number; estado: string;
  pago: { estado: string; fecha: Date; referencia: string | null; metodo: string } | null;
  ruta: { id: number; placa: string; fechaRecogida: string } | null; costoRuta: number; // ruta null: cargo de un pedido cancelado
};

/** La factura del pedido y los datos de su ruta; 409 si la ruta aún no cierra. Un cancelado ya no tiene ruta. */
export async function facturaDePedido(pedidoId: number, rutaId: number | null): Promise<FacturaRuteo> {
  const [f, ruta] = await Promise.all([
    prisma.factura.findUnique({ where: { pedidoId }, include: { pago: true } }),
    rutaId === null ? null : prisma.ruta.findUnique({ where: { id: rutaId } }),
  ]);
  if (!f) throw new AppError(409, "La factura se emite cuando la ruta cierra");
  return {
    id: f.id, numero: `REC-${String(f.id).padStart(4, "0")}`, ncf: f.ncf, emitidaEn: f.emitidaEn,
    subtotal: f.subtotal.toNumber(), itbis: f.itbis.toNumber(), total: f.total.toNumber(), estado: f.estado,
    pago: f.pago && { estado: f.pago.estado, fecha: f.pago.fecha, referencia: f.pago.referencia, metodo: f.pago.metodo },
    ruta: ruta && { id: ruta.id, placa: ruta.camionPlaca, fechaRecogida: fechaLocal(ruta.fechaSalida) }, costoRuta: ruta?.costoTotal.toNumber() ?? 0,
  };
}

type RutaOcupada = { fechaSalida: Date; fraccion: number };
/** Rutas que ya salieron: las abiertas y programadas aún pueden cambiar de carga y las canceladas no llevan. */
export const yaSalieron = { estado: { in: [EstadoRuta.EN_CURSO, EstadoRuta.COMPLETADA] } } satisfies Prisma.RutaWhereInput;

/** max(peso, volumen) ocupado ÷ capacidad del camión, en [0, 1], de cada ruta que cumple `where`. */
export async function ocupaciones(where: Prisma.RutaWhereInput): Promise<RutaOcupada[]> {
  const rutas = await prisma.ruta.findMany({ where, select: { fechaSalida: true, camionPlaca: true, pesoOcupadoKg: true, volumenOcupadoM3: true } });
  const camiones = await camionesPorPlaca(rutas.map((r) => r.camionPlaca));
  return rutas.map((r) => {
    const c = camiones.get(r.camionPlaca)!;
    return { fechaSalida: r.fechaSalida, fraccion: Math.max(r.pesoOcupadoKg.toNumber() / c.capacidadPesoKg, r.volumenOcupadoM3.toNumber() / c.capacidadVolumenM3) };
  });
}

const media = (rutas: RutaOcupada[]) =>
  rutas.length === 0 ? 0 : Math.round((rutas.reduce((s, r) => s + r.fraccion, 0) / rutas.length) * 10_000) / 10_000;

/** Ocupación promedio de las rutas que cumplen `where`; 0 si no hay. */
export const ocupacionMedia = async (where: Prisma.RutaWhereInput): Promise<number> => media(await ocupaciones(where));

/** Ocupación promedio de cada mes de `meses`, por fecha de salida; 0 en los meses sin rutas. */
export async function ocupacionPorMes(where: Prisma.RutaWhereInput, meses: string[]): Promise<number[]> {
  const fechaSalida = { gte: rangoDeMes(meses[0]).gte, lt: rangoDeMes(meses[meses.length - 1]).lt };
  const rutas = await ocupaciones({ AND: [where, { fechaSalida }] });
  return meses.map((m) => media(rutas.filter((r) => claveMes(r.fechaSalida) === m)));
}
