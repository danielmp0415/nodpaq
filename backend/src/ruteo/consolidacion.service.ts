import type { Prisma, Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { buscarCamionDisponible, obtenerCamion, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { EstadoRuta } from "../core/estados.js";
import { datosRuteo, pedidosDeRuta, type DatosRuteoPedido } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { aHoraLocal, diaLocal } from "../lib/fechas.js";
import { MAX_PUNTOS, obtenerProveedor } from "./distancias.js";
import { costoSecuencia, mejorInsercion, optimizar, type FnDistancia, type Parada } from "./insercion.js";
import { cotizarRuta, pesoCobrable, round2, type Cotizacion } from "./pricing.js";

/** Id provisional del pedido nuevo mientras se planifica (aún no existe en BD). */
export const PEDIDO_NUEVO = -1;

type Motivo = "CAPACIDAD_PESO" | "CAPACIDAD_VOLUMEN" | "PARADAS" | "DESVIO";
// `opcion` es el ordinal (1, 2, …) de la ruta evaluada: no se exponen ids de rutas ajenas al cliente.
export type CandidataEvaluada = {
  opcion: number;
  resultado: "GANADORA" | "VALIDA" | "DESCARTADA";
  motivo: Motivo | null;
  deltaKm: number | null;
  costoInsercion: number | null;
  libreVolumenM3: number;
  librePesoKg: number;
};
export type Evaluacion = { candidatas: CandidataEvaluada[]; rutaNueva: boolean; duracionMs: number };

type PedidoPlan = Omit<DatosRuteoPedido, "empresaId">;
type Carga = { pesoKg: number; volumenM3: number };
type Distancias = { km: FnDistancia; minutos: FnDistancia };

export type PlanInsercion = {
  rutaId: number | null; // null = ruta nueva
  conductorId: number;
  camion: CamionRuteo;
  secuencia: Parada[];
  cotizacion: Cotizacion; // la del pedido nuevo
  cotizaciones: Map<number, Cotizacion>; // todos los de la ruta (precio vigente), incluido el nuevo
  distanciaTotalKm: number;
  llena: boolean;
  evaluacion: Evaluacion;
  carga: Carga;
  fechaSalida: Date;
  llegadaEstimada: Date;
  origenProvincia: string;
  destinoProvincia: string;
};

/** Una forma de llevar el pedido (insertado en una ruta abierta o en una ruta nueva). */
type Opcion = Pick<PlanInsercion, "rutaId" | "conductorId" | "camion" | "secuencia"> & { pedidos: PedidoPlan[]; dist: Distancias };
type RutaAbierta = { id: number; conductorId: number; camion: CamionRuteo; secuencia: Parada[]; pedidos: PedidoPlan[] };
type Evaluada = { entrada: CandidataEvaluada; opcion: Opcion | null; deltaKm: number };

const sumar = (pedidos: Carga[]): Carga => ({
  pesoKg: pedidos.reduce((a, p) => a + p.pesoKg, 0),
  volumenM3: pedidos.reduce((a, p) => a + p.volumenM3, 0),
});

/** Una sola llamada a la matriz con la recogida y la entrega de cada pedido. */
export async function medir(pedidos: PedidoPlan[]): Promise<Distancias> {
  const m = await obtenerProveedor().matriz(pedidos.flatMap((p) => [p.origen, p.destino]));
  const indice = new Map(pedidos.map((p, i) => [p.id, i]));
  const pos = (s: Parada) => 2 * (indice.get(s.pedidoId) ?? -1) + (s.tipo === "ENTREGA" ? 1 : 0);
  return { km: (a, b) => m.km[pos(a)][pos(b)], minutos: (a, b) => m.minutos[pos(a)][pos(b)] };
}

export async function cargarRuta(r: Ruta): Promise<RutaAbierta> {
  const ids = await pedidosDeRuta(r.id);
  const paradas = await prisma.paradaRuta.findMany({
    where: { pedidoId: { in: ids } },
    orderBy: { orden: "asc" },
    select: { pedidoId: true, tipo: true },
  });
  const secuencia = paradas.map((p): Parada => ({ pedidoId: p.pedidoId, tipo: p.tipo === "ENTREGA" ? "ENTREGA" : "RECOGIDA" }));
  const [pedidos, camion] = await Promise.all([datosRuteo(ids), obtenerCamion(r.camionPlaca)]);
  return { id: r.id, conductorId: r.conductorId, camion, secuencia, pedidos };
}

/** Rutas abiertas del día (candidatas) y placas ocupadas ese día (cualquier estado). */
async function rutasDelDia(fechaSalida: Date): Promise<{ abiertas: RutaAbierta[]; placas: string[] }> {
  const rutas = await prisma.ruta.findMany({ where: { fechaSalida: diaLocal(fechaSalida) }, orderBy: { id: "asc" } });
  const abiertas = await Promise.all(rutas.filter((r) => r.estado === EstadoRuta.ABIERTA).map(cargarRuta));
  return { abiertas, placas: rutas.map((r) => r.camionPlaca) };
}

function motivoCapacidad(nuevo: Carga, libre: Carga): Motivo | null {
  if (nuevo.pesoKg > libre.pesoKg) return "CAPACIDAD_PESO";
  if (nuevo.volumenM3 > libre.volumenM3) return "CAPACIDAD_VOLUMEN";
  return null;
}

async function evaluarRuta(ruta: RutaAbierta, nuevo: PedidoPlan, opcion: number): Promise<Evaluada> {
  const carga = sumar(ruta.pedidos);
  const libre = { pesoKg: round2(ruta.camion.capacidadPesoKg - carga.pesoKg), volumenM3: round2(ruta.camion.capacidadVolumenM3 - carga.volumenM3) };
  const base = { opcion, librePesoKg: libre.pesoKg, libreVolumenM3: libre.volumenM3 };
  // Google admite MAX_PUNTOS puntos (2 por pedido): una ruta más larga se descarta en vez de fallar toda la planificación.
  const capacidad = motivoCapacidad(nuevo, libre) ?? (2 * (ruta.pedidos.length + 1) > MAX_PUNTOS ? "PARADAS" : null);
  if (capacidad) return { entrada: { ...base, resultado: "DESCARTADA", motivo: capacidad, deltaKm: null, costoInsercion: null }, opcion: null, deltaKm: Infinity };
  const pedidos = [...ruta.pedidos, nuevo];
  const dist = await medir(pedidos);
  // Se reoptimiza la ruta completa con el pedido nuevo; deltaKm es contra la ruta tal como está hoy.
  const secuencia = optimizar(mejorInsercion(ruta.secuencia, PEDIDO_NUEVO, dist.km).secuencia, dist.km);
  const deltaKm = costoSecuencia(secuencia, dist.km) - costoSecuencia(ruta.secuencia, dist.km);
  const valida = deltaKm <= config.ruteo.maxDesvioKm;
  const entrada: CandidataEvaluada = {
    ...base, resultado: valida ? "VALIDA" : "DESCARTADA", motivo: valida ? null : "DESVIO",
    deltaKm: round2(deltaKm), costoInsercion: round2(deltaKm * ruta.camion.costoPorKm),
  };
  const insercion = { rutaId: ruta.id, conductorId: ruta.conductorId, camion: ruta.camion, secuencia, pedidos, dist };
  return { entrada, opcion: valida ? insercion : null, deltaKm };
}

/** La válida de menor deltaKm pasa a GANADORA (empate: la ruta más antigua). */
function elegir(evaluadas: Evaluada[]): Opcion | null {
  let mejor: Evaluada | null = null;
  for (const e of evaluadas) {
    if (e.opcion && (!mejor || e.deltaKm < mejor.deltaKm)) mejor = e;
  }
  if (!mejor) return null;
  mejor.entrada.resultado = "GANADORA";
  return mejor.opcion;
}

async function rutaNueva(nuevo: PedidoPlan, dia: { fechaSalida: Date; placas: string[] }): Promise<Opcion> {
  const libre = await buscarCamionDisponible({ carga: nuevo, excluirPlacas: dia.placas, fecha: dia.fechaSalida });
  if (!libre) throw new AppError(409, "No hay un camión disponible con capacidad para este pedido en esa fecha");
  const secuencia: Parada[] = [{ pedidoId: PEDIDO_NUEVO, tipo: "RECOGIDA" }, { pedidoId: PEDIDO_NUEVO, tipo: "ENTREGA" }];
  return { rutaId: null, conductorId: libre.conductorId, camion: libre.camion, secuencia, pedidos: [nuevo], dist: await medir([nuevo]) };
}

/** RF-05.4: la primera parada a `salida`; cada una suma el viaje desde la anterior más MINUTOS_POR_PARADA; se llega tras la última parada. */
export function horasDeParadas(secuencia: Parada[], minutos: FnDistancia, salida: Date): { horas: Date[]; llegada: Date } {
  const parada = config.ruteo.minutosPorParada * 60_000;
  let t = salida.getTime();
  const horas = secuencia.map((p, i) => {
    if (i > 0) t += minutos(secuencia[i - 1], p) * 60_000 + parada;
    return new Date(t);
  });
  return { horas, llegada: new Date(t + parada) };
}

const estaLlena = (carga: Carga, camion: CamionRuteo): boolean =>
  carga.pesoKg / camion.capacidadPesoKg >= config.ruteo.umbralCierreCapacidad ||
  carga.volumenM3 / camion.capacidadVolumenM3 >= config.ruteo.umbralCierreCapacidad;

/** Provincia de la primera recogida y de la última entrega. */
function provincias(o: Opcion): { origenProvincia: string; destinoProvincia: string } {
  const pedido = (p: Parada | undefined) => o.pedidos.find((x) => x.id === p?.pedidoId);
  const primero = pedido(o.secuencia[0]);
  const ultimo = pedido(o.secuencia[o.secuencia.length - 1]);
  if (!primero || !ultimo) throw new Error("secuencia sin pedidos");
  return { origenProvincia: primero.origen.provincia, destinoProvincia: ultimo.destino.provincia };
}

function armarPlan(o: Opcion, fechaSalida: Date, evaluacion: Evaluacion): PlanInsercion {
  const carga = sumar(o.pedidos);
  const pesosKg = new Map(o.pedidos.map((p) => [p.id, pesoCobrable(p)]));
  const cotizaciones = cotizarRuta(o.secuencia, { pesosKg, dist: o.dist.km, costoPorKm: o.camion.costoPorKm });
  return {
    rutaId: o.rutaId, conductorId: o.conductorId, camion: o.camion, secuencia: o.secuencia, evaluacion, carga, fechaSalida,
    cotizacion: cotizaciones.get(PEDIDO_NUEVO)!, cotizaciones,
    distanciaTotalKm: costoSecuencia(o.secuencia, o.dist.km),
    llena: estaLlena(carga, o.camion),
    llegadaEstimada: horasDeParadas(o.secuencia, o.dist.minutos, fechaSalida).llegada,
    ...provincias(o),
  };
}

/** Solo lecturas y Google Maps: no escribe nada, así un fallo no deja datos a medias. */
export async function planificar(datos: Omit<DatosRuteoPedido, "id" | "empresaId">): Promise<PlanInsercion> {
  const inicio = performance.now();
  const nuevo: PedidoPlan = { ...datos, id: PEDIDO_NUEVO };
  const fechaSalida = aHoraLocal(nuevo.fechaRecogida, config.ruteo.horaSalida);
  const { abiertas, placas } = await rutasDelDia(fechaSalida);
  const evaluadas = await Promise.all(abiertas.map((r, i) => evaluarRuta(r, nuevo, i + 1)));
  const elegida = elegir(evaluadas);
  const opcion = elegida ?? (await rutaNueva(nuevo, { fechaSalida, placas }));
  const evaluacion: Evaluacion = { candidatas: evaluadas.map((e) => e.entrada), rutaNueva: elegida === null, duracionMs: 0 };
  const plan = armarPlan(opcion, fechaSalida, evaluacion);
  evaluacion.duracionMs = Math.round(performance.now() - inicio);
  return plan;
}

function datosRuta(plan: PlanInsercion) {
  const { carga } = plan;
  const costoTotal = plan.cotizacion.costoRutaAlCotizar;
  return {
    origenProvincia: plan.origenProvincia, destinoProvincia: plan.destinoProvincia,
    fechaSalida: plan.fechaSalida, llegadaEstimada: plan.llegadaEstimada,
    pesoOcupadoKg: round2(carga.pesoKg), volumenOcupadoM3: round2(carga.volumenM3),
    distanciaTotalKm: round2(plan.distanciaTotalKm), costoTotal,
    tarifaKg: round2(costoTotal / carga.pesoKg), tarifaM3: round2(costoTotal / carga.volumenM3),
    estado: EstadoRuta.ABIERTA,
  };
}

/** La ruta elegida pudo cerrarse entre planificar y guardar (el cierre no pasa por la cola). */
async function actualizarAbierta(tx: Prisma.TransactionClient, rutaId: number, datos: ReturnType<typeof datosRuta>): Promise<number> {
  const { count } = await tx.ruta.updateMany({ where: { id: rutaId, estado: EstadoRuta.ABIERTA }, data: datos });
  if (count !== 1) throw new AppError(409, "La ruta ya no admite pedidos");
  return rutaId;
}

/** Precio vigente y km dentro del camión de los pedidos que ya estaban en la ruta (el nuevo lo guarda quien llama). */
async function recotizarAnteriores(tx: Prisma.TransactionClient, plan: PlanInsercion): Promise<void> {
  for (const [id, c] of plan.cotizaciones) {
    if (id === PEDIDO_NUEVO) continue;
    const data = { precioCotizado: c.precio, precioIndividual: c.precioIndividual, distanciaCompartidaKm: round2(c.distanciaPedidoKm) };
    await tx.pedido.update({ where: { id }, data });
  }
}

/** Crea o actualiza la ruta, reemplaza las paradas de sus pedidos y recotiza los que ya estaban (el precio es de referencia hasta el cierre). */
export async function aplicarPlan(tx: Prisma.TransactionClient, plan: PlanInsercion, pedidoId: number): Promise<{ rutaId: number; precioCotizado: number }> {
  const datos = datosRuta(plan);
  const rutaId = plan.rutaId === null
    ? (await tx.ruta.create({ data: { ...datos, camionPlaca: plan.camion.placa, conductorId: plan.conductorId } })).id
    : await actualizarAbierta(tx, plan.rutaId, datos);
  const paradas = plan.secuencia.map((p, orden) => ({ pedidoId: p.pedidoId === PEDIDO_NUEVO ? pedidoId : p.pedidoId, tipo: p.tipo, orden }));
  await tx.paradaRuta.deleteMany({ where: { pedidoId: { in: paradas.map((p) => p.pedidoId) } } });
  await tx.paradaRuta.createMany({ data: paradas });
  await recotizarAnteriores(tx, plan);
  return { rutaId, precioCotizado: plan.cotizacion.precio };
}
