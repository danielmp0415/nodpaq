import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { texto } from "../../http/validacion.js";
import { config } from "../../config.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { codigoEntrega } from "../../lib/codigoEntrega.js";
import { corteDe, esquemaFecha, formatearFecha, parsearFecha } from "../../lib/fechas.js";
import { serializar } from "../../lib/serializar.js";
import { cerrarRuta } from "../../ruteo/cierre.service.js";
import { aplicarPlan, planificar, type Evaluacion, type PlanInsercion } from "../../ruteo/consolidacion.service.js";
import { validarVentanas, ventanasPedidas, type Ventana, type Ventanas } from "../../ruteo/horario.js";
import { round2 } from "../../ruteo/pricing.js";
import { horasDeRecogida } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { filtroPedidos } from "../alcance.js";
import { EstadoPedido, EstadoRuta, TIPO_RECHAZO } from "../estados.js";
import { cargoCancelacion } from "./cancelacion.js";
import { resumenesDePedidos, type ResumenPedido } from "./pedidos.consultas.js";
import { registrarError } from "../../lib/registro.js";

const punto = z.object({
  direccion: texto(200), provincia: texto(80), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
});
// Decimal(10,2): mínimo 0.01 (si no, se redondea a 0) y menor que 10^8.
const medida = z.number().min(0.01).lt(100_000_000);

export const esquemaDestinatario = z.object({
  nombre: texto(100),
  telefono: z.string().trim().regex(/^[0-9+\-() ]{7,20}$/, "Teléfono inválido"),
  correo: z.string().trim().pipe(z.email().max(120)).transform((e) => e.toLowerCase()).optional(),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM)").optional();

// Sin .strict(): un `sucursalId` enviado se descarta; la sucursal es siempre la del usuario.
export const esquemaNuevoPedido = z.object({
  origen: punto, destino: punto, volumenM3: medida, pesoKg: medida,
  bultos: z.number().int().min(1).max(32767), fechaRecogida: esquemaFecha, descripcion: z.string().trim().max(255).optional(),
  // RF-03.7: cuatro horas opcionales; lo vacío toma el límite de la jornada (`ventanasPedidas`).
  horario: z.object({ recogidaDesde: hhmm, recogidaHasta: hhmm, entregaDesde: hhmm, entregaHasta: hhmm }).optional(),
  destinatario: esquemaDestinatario,
});
export type NuevoPedido = z.infer<typeof esquemaNuevoPedido>;
/** Para cotizar todavía no hace falta saber quién recibe. */
export const esquemaCotizacion = esquemaNuevoPedido.partial({ destinatario: true });
export type Cotizacion = z.infer<typeof esquemaCotizacion>;

const incluir = {
  creadoPor: { include: { sucursal: true } },
  ruta: {
    select: { estado: true, camionPlaca: true, conductor: { select: { nombre: true } }, camion: { select: { transportista: { select: { id: true, nombre: true } } } } },
  },
  calificacion: true,
  reclamo: true,
  intento: true,
  recogida: true,
} satisfies Prisma.PedidoInclude;
type Fila = Prisma.PedidoGetPayload<{ include: typeof incluir }>;
const num = (d: Prisma.Decimal | null) => (d ? d.toNumber() : null);

/** foto_entrega.tipo_foto de la foto de la carga entregada (el seed usa CARGA, FIRMA y DANO). */
export const CATEGORIA_FOTO = "CARGA";
const contarFotos = { _count: { select: { fotos: { where: { tipo: CATEGORIA_FOTO } } } } } satisfies Prisma.EntregaInclude;
type FilaEntrega = Prisma.EntregaGetPayload<{ include: typeof contarFotos }>;
type IncidenciaCliente = { tipo: string; estado: string; creadaEn: string; resueltaEn: string | null; notaResolucion: string | null };
type Extras = { r: ResumenPedido; recogida?: { estimada: Date | null; real: Date | null }; entrega?: FilaEntrega; incidencias: IncidenciaCliente[] };

const entregaDTO = (e: FilaEntrega) => ({
  en: e.confirmadaEn.toISOString(), recibidoPor: e.recibidoPor, bultosCompletos: e.bultosCompletos, nota: e.nota, tieneFoto: e._count.fotos > 0,
});

/** Lo que costaría cancelarlo ahora (para mostrarlo antes de confirmar); null si ya no se puede. */
const cargoDe = (p: Fila, { r, recogida }: Pick<Extras, "r" | "recogida">) => cargoCancelacion({
  estado: p.estado, precio: r.precioCotizado, fechaRecogida: p.fechaRecogida, rutaIniciada: p.ruta?.estado === EstadoRuta.EN_CURSO, recogida,
}, new Date());

/** Quién lleva el pedido; mientras la ruta está abierta, al cerrarla puede pasar a un camión más barato. */
const transporteDTO = ({ ruta: r }: Fila) => r && { placa: r.camionPlaca, conductor: r.conductor.nombre, transportista: r.camion.transportista };

const destinatarioDTO = (p: Fila) =>
  p.destinatarioNombre && p.destinatarioTelefono ? { nombre: p.destinatarioNombre, telefono: p.destinatarioTelefono, correo: p.destinatarioCorreo } : null;

const horasDTO = (h: Extras["recogida"]) => ({ horaRecogidaEstimada: h?.estimada?.toISOString() ?? null, recogidoEn: h?.real?.toISOString() ?? null });
const calificacionDTO = ({ notaConductor, notaServicio, comentario }: NonNullable<Fila["calificacion"]>) => ({ notaConductor, notaServicio, comentario });
const reclamoDTO = ({ tipo, detalle, estado, creadoEn, resueltoEn, notaResolucion }: NonNullable<Fila["reclamo"]>) => ({
  tipo, detalle, estado, creadoEn: creadoEn.toISOString(), resueltoEn: resueltoEn?.toISOString() ?? null, notaResolucion,
});

// La foto sale por GET /pedidos/:id/foto-intento; aquí solo si la hay.
const intentoDTO = ({ motivo, nota, fecha, foto, devueltoEn, devueltoA }: NonNullable<Fila["intento"]>) => ({
  motivo, nota, en: fecha.toISOString(), tieneFoto: foto !== null, devueltoEn: devueltoEn?.toISOString() ?? null, devueltoA,
});

const ventanaDTO = (inicio: Date | null, fin: Date | null) => (inicio && fin ? { inicio: inicio.toISOString(), fin: fin.toISOString() } : null);

// La sucursal de un pedido es la de quien lo creó (un AC: su sucursal principal); el panel agrupa por la misma.
function aDTO(p: Fila, { r, recogida, entrega, incidencias }: Extras) {
  const s = p.creadoPor.sucursal;
  return {
    id: p.id, estado: p.estado,
    sucursal: s && { id: s.id, nombre: s.nombre },
    creadoPor: { id: p.creadoPor.id, nombre: p.creadoPor.nombre },
    origen: { direccion: p.origenDireccion, provincia: p.origenProvincia, lat: num(p.origenLat), lng: num(p.origenLng) },
    destino: { direccion: p.destinoDireccion, provincia: p.destinoProvincia, lat: num(p.destinoLat), lng: num(p.destinoLng) },
    volumenM3: p.volumenM3.toNumber(), pesoKg: p.pesoKg.toNumber(), bultos: p.bultos, descripcion: p.descripcionCarga,
    fechaRecogida: formatearFecha(p.fechaRecogida), rutaId: p.rutaId, transporte: transporteDTO(p),
    precioCotizado: r.precioCotizado, precioIndividual: r.precioIndividual, ahorro: round2(r.precioIndividual - r.precioCotizado),
    tonKm: r.tonKm, participacion: r.participacion, ...horasDTO(recogida),
    ventanaRecogida: ventanaDTO(p.ventanaInicio, p.ventanaFin), ventanaEntrega: ventanaDTO(p.entregaInicio, p.entregaFin), destinatario: destinatarioDTO(p), cargoCancelacion: cargoDe(p, { r, recogida }),
    codigoEntrega: codigoEntrega(p.id, p.versionCodigo),
    entrega: entrega ? entregaDTO(entrega) : null, intento: p.intento && intentoDTO(p.intento),
    recogida: p.recogida && { bultos: p.recogida.bultos, nota: p.recogida.nota, tieneFoto: p.recogida.foto !== null }, creadoEn: p.creadoEn, incidencias,
    reclamo: p.reclamo && reclamoDTO(p.reclamo),
    calificacion: p.calificacion && calificacionDTO(p.calificacion),
  };
}
export type PedidoDTO = ReturnType<typeof aDTO>;

function validarFechaYLugares(input: Cotizacion, ahora: Date): Date {
  if (input.origen.lat === input.destino.lat && input.origen.lng === input.destino.lng) {
    throw new AppError(422, "Origen y destino no pueden ser iguales");
  }
  const fechaRecogida = parsearFecha(input.fechaRecogida);
  if (ahora >= corteDe(fechaRecogida)) {
    throw new AppError(422, `La fecha de recogida debe ser posterior al corte de las ${config.ruteo.horaCorte}:00 del día anterior`);
  }
  return fechaRecogida;
}

export const datosPedido = (creadoPorId: number, input: NuevoPedido, fechaRecogida: Date) => ({
  creadoPorId, estado: EstadoPedido.ASIGNADO,
  origenDireccion: input.origen.direccion, origenProvincia: input.origen.provincia, origenLat: input.origen.lat, origenLng: input.origen.lng,
  destinoDireccion: input.destino.direccion, destinoProvincia: input.destino.provincia, destinoLat: input.destino.lat, destinoLng: input.destino.lng,
  fechaRecogida, fechaEntregaRequerida: fechaRecogida, descripcionCarga: input.descripcion || null,
  pesoKg: input.pesoKg, volumenM3: input.volumenM3, bultos: input.bultos,
  destinatarioNombre: input.destinatario.nombre, destinatarioTelefono: input.destinatario.telefono, destinatarioCorreo: input.destinatario.correo ?? null,
});

/** RF-04.3: si el pedido llenó el camión, la ruta cierra ya. Si falla, el pedido sigue creado y el job la cerrará. */
async function cerrarSiLlena(plan: PlanInsercion, fila: Fila, ahora: Date): Promise<Fila> {
  if (!plan.llena || fila.rutaId === null) return fila;
  try {
    await cerrarRuta(fila.rutaId, ahora);
  } catch (e) {
    registrarError(`No se pudo cerrar la ruta llena ${fila.rutaId}:`, e);
    return fila;
  }
  return prisma.pedido.findUniqueOrThrow({ where: { id: fila.id }, include: incluir });
}

/** Fecha y lugares válidos, y ventanas posibles (400 sin cotizar si no). */
export function validarPedido(input: Cotizacion, ahora: Date): { fechaRecogida: Date; ventanas: Ventanas } {
  const fechaRecogida = validarFechaYLugares(input, ahora);
  const ventanas = ventanasPedidas(fechaRecogida, input.horario ?? {});
  const problema = validarVentanas(ventanas);
  if (problema) throw new AppError(400, problema);
  return { fechaRecogida, ventanas };
}

function planDe(u: UsuarioSesion, input: Cotizacion, ahora: Date): Promise<PlanInsercion> {
  const { fechaRecogida, ventanas } = validarPedido(input, ahora);
  if (u.sucursalId === null) throw new AppError(409, "El usuario no tiene sucursal");
  const { origen, destino, pesoKg, volumenM3 } = input;
  return planificar({ origen, destino, pesoKg, volumenM3, fechaRecogida, ventanas });
}

const isoVentana = (v: Ventana | null) => v && { inicio: v.inicio.toISOString(), fin: v.fin.toISOString() };

/** Vista previa sin guardar: precio estimado, hora estimada de recogida y las ventanas. Si con los horarios puestos
 * ninguna ruta compartida sirve, `rutaNueva` avisa que pagará el envío individual. */
export async function cotizarPedido(u: UsuarioSesion, input: Cotizacion, ahora = new Date()) {
  return resumenCotizacion(await planDe(u, input, ahora));
}

export function resumenCotizacion(plan: PlanInsercion) {
  return {
    precio: plan.cotizacion.precio, precioIndividual: plan.cotizacion.precioIndividual, rutaNueva: plan.evaluacion.rutaNueva,
    horaRecogida: plan.horaRecogida.toISOString(), ventana: isoVentana(plan.ventanas.recogida), ventanaEntrega: isoVentana(plan.ventanas.entrega),
  };
}

/** Planifica (lecturas + Google Maps) fuera de la transacción y luego guarda pedido, ruta y paradas juntos. */
export async function crearPedido(u: UsuarioSesion, input: NuevoPedido, ahora = new Date()): Promise<{ pedido: PedidoDTO; evaluacion: Evaluacion }> {
  validarPedido(input, ahora); // falla antes de entrar a la cola
  return serializar(async () => {
    const plan = await planDe(u, input, ahora);
    const fila = await prisma.$transaction(async (tx) => {
      const { id } = await tx.pedido.create({ data: datosPedido(u.id, input, parsearFecha(input.fechaRecogida)) });
      const { rutaId, precioCotizado } = await aplicarPlan(tx, plan, id);
      const { precioIndividual, distanciaPedidoKm } = plan.cotizacion;
      const data = {
        rutaId, precioCotizado, precioIndividual, distanciaCompartidaKm: round2(distanciaPedidoKm),
        ventanaInicio: plan.ventanas.recogida.inicio, ventanaFin: plan.ventanas.recogida.fin,
        entregaInicio: plan.ventanas.entrega?.inicio ?? null, entregaFin: plan.ventanas.entrega?.fin ?? null,
      };
      return tx.pedido.update({ where: { id }, data, include: incluir });
    });
    const final = await cerrarSiLlena(plan, fila, ahora);
    return { pedido: (await aDTOs([final]))[0], evaluacion: plan.evaluacion };
  });
}

/** Incidencias del pedido y de su ruta: sin el detalle del conductor, y la nota de resolución solo de las del propio pedido
 * (las de otro pedido de la ruta pueden nombrar a otro cliente). */
async function incidenciasDe(filas: Fila[]): Promise<(f: Fila) => IncidenciaCliente[]> {
  const rutaIds = filas.flatMap((f) => (f.rutaId === null ? [] : [f.rutaId]));
  const lista = await prisma.incidencia.findMany({
    where: { OR: [{ pedidoId: { in: filas.map((f) => f.id) } }, { pedido: { rutaId: { in: rutaIds } } }], tipo: { nombre: { not: TIPO_RECHAZO } } }, // RF-05.8: es entre transportista y plataforma
    select: { pedidoId: true, estado: true, reportadaEn: true, resueltaEn: true, notaResolucion: true, tipo: { select: { nombre: true } }, pedido: { select: { rutaId: true } } },
    orderBy: [{ reportadaEn: "asc" }, { id: "asc" }],
  });
  const dto = (i: (typeof lista)[number], propia: boolean): IncidenciaCliente => ({
    tipo: i.tipo.nombre, estado: i.estado, creadaEn: i.reportadaEn.toISOString(), resueltaEn: i.resueltaEn?.toISOString() ?? null,
    notaResolucion: propia ? i.notaResolucion : null,
  });
  return (f) => lista.filter((i) => i.pedidoId === f.id || (f.rutaId !== null && i.pedido?.rutaId === f.rutaId)).map((i) => dto(i, i.pedidoId === f.id));
}

async function aDTOs(filas: Fila[]): Promise<PedidoDTO[]> {
  const ids = filas.map((f) => f.id);
  const [resumenes, horas, entregas, incidencias] = await Promise.all([
    resumenesDePedidos(ids), horasDeRecogida(ids),
    prisma.entrega.findMany({ where: { pedidoId: { in: ids } }, include: contarFotos }), incidenciasDe(filas),
  ]);
  const entregaDe = new Map(entregas.map((e) => [e.pedidoId, e]));
  return filas.map((f) => aDTO(f, { r: resumenes.get(f.id)!, recogida: horas.get(f.id), entrega: entregaDe.get(f.id), incidencias: incidencias(f) }));
}

/** PedidoDTO de los pedidos que cumplan la búsqueda (el alcance lo pone quien llama). */
export async function buscarPedidos(busqueda: Pick<Prisma.PedidoFindManyArgs, "where" | "orderBy" | "take">): Promise<PedidoDTO[]> {
  return aDTOs(await prisma.pedido.findMany({ ...busqueda, include: incluir }));
}

export async function listarPedidos(u: UsuarioSesion, sucursalId?: number): Promise<PedidoDTO[]> {
  const deSucursal: Prisma.PedidoWhereInput = sucursalId === undefined ? {} : { creadoPor: { sucursalId } };
  return buscarPedidos({ where: { AND: [filtroPedidos(u), deSucursal] }, orderBy: [{ creadoEn: "desc" }, { id: "desc" }] });
}

/** 404 tanto si no existe como si está fuera del alcance del usuario. */
export async function obtenerPedidoVisible(u: UsuarioSesion, pedidoId: number): Promise<PedidoDTO> {
  const fila = await prisma.pedido.findFirst({ where: { AND: [{ id: pedidoId }, filtroPedidos(u)] }, include: incluir });
  if (!fila) throw new AppError(404, "Pedido no encontrado");
  return (await aDTOs([fila]))[0];
}
