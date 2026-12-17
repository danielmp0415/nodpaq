import type { Prisma, Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { buscarCamionDisponible, obtenerCamion, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { EstadoRuta, rutaVigente } from "../core/estados.js";
import { datosRuteo, pedidosDeRuta, recotizarPedidos, type DatosRuteoPedido, type Recotizacion } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { diaLocal } from "../lib/fechas.js";
import { MAX_PUNTOS, obtenerProveedor } from "./distancias.js";
import { jornada, simularHorario, ventanasDe, type Horario, type Ventanas } from "./horario.js";
import { costoSecuencia, mejorInsercion, optimizar, type Contexto, type FnDistancia, type Parada } from "./insercion.js";
import { cotizarRuta, pesoCobrable, round2, type Cotizacion } from "./pricing.js";

/** Id provisional del pedido nuevo mientras se planifica (aún no existe en BD). */
export const PEDIDO_NUEVO = -1;

type Motivo = "CAPACIDAD_PESO" | "CAPACIDAD_VOLUMEN" | "PARADAS" | "DESVIO" | "HORARIO";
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

/** Lo que se guarda de una ruta abierta cada vez que cambia: orden, horas, precios y totales. */
export type RutaArmada = {
  secuencia: Parada[];
  cotizaciones: Map<number, Cotizacion>; // todos los de la ruta (precio vigente)
  costoTotal: number;
  distanciaTotalKm: number;
  llena: boolean;
  carga: Carga;
  fechaSalida: Date; // = hora de la primera parada
  llegadaEstimada: Date;
  horas: Date[]; // hora estimada de cada parada de `secuencia`
  origenProvincia: string;
  destinoProvincia: string;
};

export type PlanInsercion = RutaArmada & {
  rutaId: number | null; // null = ruta nueva
  conductorId: number;
  camion: CamionRuteo;
  cotizacion: Cotizacion; // la del pedido nuevo
  evaluacion: Evaluacion;
  horaRecogida: Date; // hora estimada de recogida del pedido nuevo
  ventanas: Ventanas; // las del pedido nuevo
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

const sinPedido = (r: RutaAbierta, id: number): RutaAbierta =>
  ({ ...r, pedidos: r.pedidos.filter((p) => p.id !== id), secuencia: r.secuencia.filter((p) => p.pedidoId !== id) });

/** Rutas abiertas del día (candidatas) y placas ocupadas ese día (cualquier estado). Al editar, el pedido `excluir`
 * sale de su ruta; si la deja vacía, ni es candidata ni ocupa su camión (se cancelará). */
async function rutasDelDia(fechaSalida: Date, excluir?: number): Promise<{ abiertas: RutaAbierta[]; placas: string[]; propia: RutaAbierta | null }> {
  const rutas = await prisma.ruta.findMany({ where: { fechaSalida: diaLocal(fechaSalida), ...rutaVigente }, orderBy: { id: "asc" } });
  const cargadas = await Promise.all(rutas.filter((r) => r.estado === EstadoRuta.ABIERTA).map(cargarRuta));
  const abiertas = excluir === undefined ? cargadas : cargadas.map((r) => sinPedido(r, excluir));
  const vacias = new Set(abiertas.filter((r) => r.pedidos.length === 0).map((r) => r.id));
  return {
    abiertas: abiertas.filter((r) => !vacias.has(r.id)), placas: rutas.filter((r) => !vacias.has(r.id)).map((r) => r.camionPlaca),
    propia: abiertas.find((r) => vacias.has(r.id)) ?? null,
  };
}

function motivoCapacidad(nuevo: Carga, libre: Carga): Motivo | null {
  if (nuevo.pesoKg > libre.pesoKg) return "CAPACIDAD_PESO";
  if (nuevo.volumenM3 > libre.volumenM3) return "CAPACIDAD_VOLUMEN";
  return null;
}

/** Horas de cada parada con las ventanas de sus pedidos, desde HORA_MIN_SALIDA del día (todos son del mismo día). */
export function horarioDe(r: { secuencia: Parada[]; pedidos: PedidoPlan[]; minutos: FnDistancia }): Horario {
  const { salida, fin } = jornada(r.pedidos[0].fechaRecogida);
  return simularHorario(r.secuencia, { minutos: r.minutos, salida, fin, ventanas: ventanasDe(r.pedidos) });
}

/** Distancias y reglas de la ruta: recoger antes de entregar (por construcción), ventanas de recogida y fin de jornada. */
function contexto(pedidos: PedidoPlan[], dist: Distancias): Contexto {
  return { km: dist.km, factible: (secuencia) => horarioDe({ secuencia, pedidos, minutos: dist.minutos }).factible };
}

type Base = Pick<CandidataEvaluada, "opcion" | "librePesoKg" | "libreVolumenM3">;
const descartada = (base: Base, motivo: Motivo): Evaluada =>
  ({ entrada: { ...base, resultado: "DESCARTADA", motivo, deltaKm: null, costoInsercion: null }, opcion: null, deltaKm: Infinity });

async function evaluarRuta(ruta: RutaAbierta, nuevo: PedidoPlan, opcion: number): Promise<Evaluada> {
  const carga = sumar(ruta.pedidos);
  const libre = { pesoKg: round2(ruta.camion.capacidadPesoKg - carga.pesoKg), volumenM3: round2(ruta.camion.capacidadVolumenM3 - carga.volumenM3) };
  const base = { opcion, librePesoKg: libre.pesoKg, libreVolumenM3: libre.volumenM3 };
  // Google admite MAX_PUNTOS puntos (2 por pedido): una ruta más larga se descarta en vez de fallar toda la planificación.
  const capacidad = motivoCapacidad(nuevo, libre) ?? (2 * (ruta.pedidos.length + 1) > MAX_PUNTOS ? "PARADAS" : null);
  if (capacidad) return descartada(base, capacidad);
  const pedidos = [...ruta.pedidos, nuevo];
  const dist = await medir(pedidos);
  const ctx = contexto(pedidos, dist);
  const insertada = mejorInsercion(ruta.secuencia, PEDIDO_NUEVO, ctx);
  if (!Number.isFinite(insertada.deltaKm)) return descartada(base, "HORARIO"); // rompería una ventana o pasaría de HORA_FIN_RUTA
  // Se reoptimiza la ruta completa con el pedido nuevo; deltaKm es contra la ruta tal como está hoy.
  const secuencia = optimizar(insertada.secuencia, ctx);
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

/** Va solo: en la ruta que dejó vacía al editarlo (si su camión aún sirve) o en una nueva con un camión libre. */
async function rutaNueva(nuevo: PedidoPlan, { placas, propia }: { placas: string[]; propia: RutaAbierta | null }): Promise<Opcion> {
  const secuencia: Parada[] = [{ pedidoId: PEDIDO_NUEVO, tipo: "RECOGIDA" }, { pedidoId: PEDIDO_NUEVO, tipo: "ENTREGA" }];
  const dist = await medir([nuevo]);
  if (!horarioDe({ secuencia, pedidos: [nuevo], minutos: dist.minutos }).factible) {
    throw new AppError(422, `Con esos horarios la entrega terminaría después de las ${config.ruteo.horaFinRuta}:00`);
  }
  if (propia && !motivoCapacidad(nuevo, { pesoKg: propia.camion.capacidadPesoKg, volumenM3: propia.camion.capacidadVolumenM3 })) {
    return { rutaId: propia.id, conductorId: propia.conductorId, camion: propia.camion, secuencia, pedidos: [nuevo], dist };
  }
  const libre = await buscarCamionDisponible({ carga: nuevo, excluirPlacas: placas, fecha: jornada(nuevo.fechaRecogida).salida });
  if (!libre) throw new AppError(409, "No hay un camión disponible con capacidad para este pedido en esa fecha");
  return { rutaId: null, conductorId: libre.conductorId, camion: libre.camion, secuencia, pedidos: [nuevo], dist };
}

const estaLlena = (carga: Carga, camion: CamionRuteo): boolean =>
  carga.pesoKg / camion.capacidadPesoKg >= config.ruteo.umbralCierreCapacidad ||
  carga.volumenM3 / camion.capacidadVolumenM3 >= config.ruteo.umbralCierreCapacidad;

type Armable = Pick<Opcion, "camion" | "secuencia" | "pedidos" | "dist">;

/** Provincia de la primera recogida y de la última entrega. */
function provincias(o: Armable): { origenProvincia: string; destinoProvincia: string } {
  const pedido = (p: Parada | undefined) => o.pedidos.find((x) => x.id === p?.pedidoId);
  const primero = pedido(o.secuencia[0]);
  const ultimo = pedido(o.secuencia[o.secuencia.length - 1]);
  if (!primero || !ultimo) throw new Error("secuencia sin pedidos");
  return { origenProvincia: primero.origen.provincia, destinoProvincia: ultimo.destino.provincia };
}

function armarRuta(o: Armable): RutaArmada {
  const carga = sumar(o.pedidos);
  const pesosKg = new Map(o.pedidos.map((p) => [p.id, pesoCobrable(p)]));
  const cotizaciones = cotizarRuta(o.secuencia, { pesosKg, dist: o.dist.km, costoPorKm: o.camion.costoPorKm });
  const { horas, llegada } = horarioDe({ secuencia: o.secuencia, pedidos: o.pedidos, minutos: o.dist.minutos });
  const distanciaTotalKm = costoSecuencia(o.secuencia, o.dist.km);
  return {
    secuencia: o.secuencia, cotizaciones, carga, distanciaTotalKm, costoTotal: round2(distanciaTotalKm * o.camion.costoPorKm),
    llena: estaLlena(carga, o.camion), horas, fechaSalida: horas[0], llegadaEstimada: llegada, ...provincias(o),
  };
}

function armarPlan(o: Opcion, evaluacion: Evaluacion): Omit<PlanInsercion, "ventanas"> {
  const ruta = armarRuta(o);
  const recogida = o.secuencia.findIndex((p) => p.pedidoId === PEDIDO_NUEVO && p.tipo === "RECOGIDA");
  return {
    ...ruta, rutaId: o.rutaId, conductorId: o.conductorId, camion: o.camion, evaluacion,
    cotizacion: ruta.cotizaciones.get(PEDIDO_NUEVO)!, horaRecogida: ruta.horas[recogida],
  };
}

/** Datos del pedido a planificar, con sus ventanas ya completadas (`ventanasPedidas`). `excluir`: el pedido que se
 * edita, que se planifica de nuevo como si no estuviera en su ruta. */
export type DatosPlanificar = Omit<DatosRuteoPedido, "id" | "empresaId" | "ventanas"> & { ventanas: Ventanas; excluir?: number };

/** Solo lecturas y Google Maps: no escribe nada, así un fallo no deja datos a medias. */
export async function planificar(datos: DatosPlanificar): Promise<PlanInsercion> {
  const inicio = performance.now();
  const { excluir, ...pedido } = datos;
  const nuevo: PedidoPlan = { ...pedido, id: PEDIDO_NUEVO };
  const { abiertas, placas, propia } = await rutasDelDia(jornada(datos.fechaRecogida).salida, excluir);
  const evaluadas = await Promise.all(abiertas.map((r, i) => evaluarRuta(r, nuevo, i + 1)));
  const elegida = elegir(evaluadas);
  const opcion = elegida ?? (await rutaNueva(nuevo, { placas: [...placas, ...(propia ? [propia.camion.placa] : [])], propia }));
  const evaluacion: Evaluacion = { candidatas: evaluadas.map((e) => e.entrada), rutaNueva: elegida === null, duracionMs: 0 };
  const plan = { ...armarPlan(opcion, evaluacion), ventanas: datos.ventanas };
  evaluacion.duracionMs = Math.round(performance.now() - inicio);
  return plan;
}

function datosRuta(plan: RutaArmada) {
  const { carga, costoTotal } = plan;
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
async function recotizarAnteriores(tx: Prisma.TransactionClient, ruta: RutaArmada): Promise<void> {
  const cambios = new Map<number, Recotizacion>();
  for (const [id, c] of ruta.cotizaciones) {
    if (id !== PEDIDO_NUEVO) cambios.set(id, { precioCotizado: c.precio, precioIndividual: c.precioIndividual, distanciaCompartidaKm: round2(c.distanciaPedidoKm) });
  }
  await recotizarPedidos(tx, cambios);
}

/** Reemplaza las paradas (orden y hora) de los pedidos de la ruta y recotiza los que ya estaban. */
async function guardarParadas(tx: Prisma.TransactionClient, ruta: RutaArmada, pedidoNuevo: number): Promise<void> {
  const paradas = ruta.secuencia.map((p, orden) => ({
    pedidoId: p.pedidoId === PEDIDO_NUEVO ? pedidoNuevo : p.pedidoId, tipo: p.tipo, orden, horaEstimada: ruta.horas[orden],
  }));
  await tx.paradaRuta.deleteMany({ where: { pedidoId: { in: paradas.map((p) => p.pedidoId) } } });
  await tx.paradaRuta.createMany({ data: paradas });
  await recotizarAnteriores(tx, ruta);
}

/** Crea o actualiza la ruta, reemplaza las paradas de sus pedidos y recotiza los que ya estaban (el precio es de referencia hasta el cierre). */
export async function aplicarPlan(tx: Prisma.TransactionClient, plan: PlanInsercion, pedidoId: number): Promise<{ rutaId: number; precioCotizado: number }> {
  const datos = datosRuta(plan);
  const rutaId = plan.rutaId === null
    ? (await tx.ruta.create({ data: { ...datos, camionPlaca: plan.camion.placa, conductorId: plan.conductorId } })).id
    : await actualizarAbierta(tx, plan.rutaId, datos);
  await guardarParadas(tx, plan, pedidoId);
  return { rutaId, precioCotizado: plan.cotizacion.precio };
}

/** La ruta abierta sin ese pedido, reoptimizada y recotizada (lecturas y Google Maps, fuera de la transacción).
 * null si no le quedan pedidos. */
export async function rutaSinPedido(r: Ruta, pedidoId: number): Promise<RutaArmada | null> {
  const ruta = await cargarRuta(r);
  const pedidos = ruta.pedidos.filter((p) => p.id !== pedidoId);
  if (pedidos.length === 0) return null;
  const dist = await medir(pedidos);
  const secuencia = optimizar(ruta.secuencia.filter((p) => p.pedidoId !== pedidoId), contexto(pedidos, dist));
  return armarRuta({ camion: ruta.camion, secuencia, pedidos, dist });
}

/** Guarda la ruta abierta tal como la dejó `rutaSinPedido`; 409 si se cerró mientras tanto. */
export async function guardarRutaAbierta(tx: Prisma.TransactionClient, rutaId: number, ruta: RutaArmada): Promise<void> {
  await actualizarAbierta(tx, rutaId, datosRuta(ruta));
  await guardarParadas(tx, ruta, PEDIDO_NUEVO);
}
