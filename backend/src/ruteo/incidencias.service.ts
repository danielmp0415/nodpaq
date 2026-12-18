import type { Incidencia, Prisma, Ruta, TipoIncidencia } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { rutasVisibles } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { correosAdminsPlataforma } from "../core/auth/usuarios.js";
import { transportistasDeCamiones } from "../core/camiones/camiones.service.js";
import { conductoresPorId } from "../core/camiones/conductores.service.js";
import { EstadoIncidencia, TERMINADOS, TIPO_RECHAZO } from "../core/estados.js";
import { contactosDePedidos, pedidosDeRuta, pedidosDeRutas, rutasDePedidos, type ContactoPedido } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { enviarCorreo, type Correo } from "../lib/correo.js";
import { avisarCreadores, mensajeDe, pad4 } from "../notificaciones/notificaciones.service.js";
import { avisarTransportista, dejarAvisoDeRuta } from "../notificaciones/transportista.service.js";
import { camionesPorPlaca } from "../core/camiones/camiones.service.js";
import { rutaDePedidoVisible } from "./rutas.consultas.js";
import { registrarError } from "../lib/registro.js";

const id = z.number().int().positive();
export const esquemaIncidencia = z.object({
  pedidoId: id, tipoId: id, detalle: z.string().trim().min(1).max(500), requiereReasignacion: z.boolean(),
  lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(),
});
export type NuevaIncidencia = z.infer<typeof esquemaIncidencia>;

type Fila = Incidencia & { tipo: TipoIncidencia };
type Contexto = {
  rutaDe: Map<number, number>; rutas: Map<number, Ruta>; porRuta: Map<number, number[]>; sinHora: number[];
  contactos: Map<number, ContactoPedido>; conductores: Awaited<ReturnType<typeof conductoresPorId>>; transportistas: Map<string, string>;
};

/** Datos de las rutas de varias incidencias con un número fijo de consultas. */
async function cargarContexto(filas: Fila[]): Promise<Contexto> {
  const rutaDe = await rutasDePedidos(filas.map((f) => f.pedidoId ?? -1));
  const rutas = await prisma.ruta.findMany({ where: { id: { in: [...new Set(rutaDe.values())] } } });
  const porRuta = await pedidosDeRutas(rutas.map((r) => r.id));
  const ids = [...porRuta.values()].flat();
  const [paradas, contactos, conductores, transportistas] = await Promise.all([
    prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids }, horaReal: null }, select: { pedidoId: true } }),
    contactosDePedidos(ids), conductoresPorId(rutas.map((r) => r.conductorId)), transportistasDeCamiones(rutas.map((r) => r.camionPlaca)),
  ]);
  return { rutaDe, rutas: new Map(rutas.map((r) => [r.id, r])), porRuta, sinHora: paradas.map((p) => p.pedidoId), contactos, conductores, transportistas };
}

const sinRuta = { rutaId: null, placa: null, transportista: null, conductor: null, paradasPendientes: 0, clientesAfectados: 0 };

/** Datos de la ruta del pedido; vacíos si la incidencia no tiene pedido o el pedido ya no tiene ruta. */
function datosDeRuta(pedidoId: number | null, lote: Contexto) {
  const rutaId = pedidoId === null ? undefined : lote.rutaDe.get(pedidoId);
  const ruta = rutaId === undefined ? undefined : lote.rutas.get(rutaId);
  if (!ruta) return sinRuta;
  const pedidos = lote.porRuta.get(ruta.id) ?? [];
  const sinEntregar = pedidos.flatMap((p) => lote.contactos.get(p) ?? []).filter((c) => !TERMINADOS.includes(c.estado));
  const c = lote.conductores.get(ruta.conductorId);
  return {
    rutaId: ruta.id, placa: ruta.camionPlaca, transportista: lote.transportistas.get(ruta.camionPlaca) ?? null,
    conductor: c ? { nombre: c.nombre, email: c.email } : null,
    paradasPendientes: lote.sinHora.filter((p) => pedidos.includes(p)).length,
    clientesAfectados: new Set(sinEntregar.map((x) => x.empresaId)).size,
  };
}

function aDTO(f: Fila, lote: Contexto) {
  return {
    id: f.id, tipo: { id: f.tipo.id, nombre: f.tipo.nombre }, pedidoId: f.pedidoId, ...datosDeRuta(f.pedidoId, lote),
    detalle: f.detalle, requiereReasignacion: f.requiereReasignacion, estado: f.estado,
    creadaEn: f.reportadaEn.toISOString(), resueltaEn: f.resueltaEn?.toISOString() ?? null, notaResolucion: f.notaResolucion,
  };
}
export type IncidenciaDTO = ReturnType<typeof aDTO>;

async function aDTOs(filas: Fila[]): Promise<IncidenciaDTO[]> {
  const lote = await cargarContexto(filas);
  return filas.map((f) => aDTO(f, lote));
}

type AvisoIncidencia = { rutaId: number; tipo: string; detalle: string; ahora: Date };

export async function avisarAdmins(correo: Omit<Correo, "para">): Promise<void> {
  for (const para of await correosAdminsPlataforma()) {
    await enviarCorreo({ ...correo, para }).catch((e: unknown) => registrarError("No se pudo avisar la incidencia a un administrador:", mensajeDe(e)));
  }
}

/** A los administradores de plataforma y a quien creó cada pedido aún sin entregar de la ruta. Un fallo solo va al log. */
async function avisarIncidencia({ rutaId, tipo, detalle, ahora }: AvisoIncidencia): Promise<void> {
  const correo = { asunto: `Incidencia en la ruta R-${pad4(rutaId)}: ${tipo}`, texto: [detalle, "", "Te avisaremos la nueva hora."].join("\n") };
  try {
    await avisarAdmins(correo);
    const contactos = await contactosDePedidos(await pedidosDeRuta(rutaId));
    const pedidoIds = [...contactos].filter(([, c]) => !TERMINADOS.includes(c.estado)).map(([p]) => p);
    await avisarCreadores({ pedidoIds, tipo: "INCIDENCIA", correo, ahora });
  } catch (e) {
    registrarError(`No se pudo avisar la incidencia de la ruta ${rutaId}:`, mensajeDe(e));
  }
}

/** El conductor reporta una incidencia de un pedido de una de sus rutas. */
export async function reportar(u: UsuarioSesion, input: NuevaIncidencia, ahora = new Date()): Promise<IncidenciaDTO> {
  const ruta = await rutaDePedidoVisible(input.pedidoId, rutasVisibles(u));
  if (!ruta) throw new AppError(404, "Pedido no encontrado");
  const tipo = await prisma.tipoIncidencia.findUnique({ where: { id: input.tipoId } });
  if (!tipo || tipo.nombre === TIPO_RECHAZO) throw new AppError(400, "Tipo de incidencia inválido"); // el rechazo es del transportista
  const fila = await prisma.incidencia.create({ data: { ...input, estado: EstadoIncidencia.ABIERTA, reportadaEn: ahora }, include: { tipo: true } });
  await avisarIncidencia({ rutaId: ruta.id, tipo: tipo.nombre, detalle: input.detalle, ahora });
  await dejarAvisoDeRuta(ruta, { tipo: "INCIDENCIA", asunto: `Incidencia en la ruta R-${pad4(ruta.id)}: ${tipo.nombre}` }, false);
  return (await aDTOs([fila]))[0];
}

/** AP: todas; AT y CO: las de pedidos de las rutas que ven. */
async function filtroIncidencias(u: UsuarioSesion): Promise<Prisma.IncidenciaWhereInput> {
  if (u.rol === "ADMIN_PLATAFORMA") return {};
  const rutas = await prisma.ruta.findMany({ where: rutasVisibles(u), select: { id: true } });
  return { pedidoId: { in: [...(await pedidosDeRutas(rutas.map((r) => r.id))).values()].flat() } };
}

/** AP, para el panel: cuántas hay abiertas, la última y las rutas que tienen alguna, sin armar el DTO de cada una. */
export async function resumenAbiertas() {
  const where = { estado: { not: EstadoIncidencia.RESUELTA } };
  const [abiertas, ultima] = await Promise.all([
    prisma.incidencia.findMany({ where, select: { pedidoId: true } }),
    prisma.incidencia.findFirst({ where, include: { tipo: true }, orderBy: [{ reportadaEn: "desc" }, { id: "desc" }] }),
  ]);
  const rutaDe = await rutasDePedidos(abiertas.flatMap((i) => (i.pedidoId === null ? [] : [i.pedidoId])));
  return {
    incidenciasAbiertas: abiertas.length, ultimaIncidencia: ultima ? (await aDTOs([ultima]))[0] : null,
    rutasConIncidencia: [...new Set(rutaDe.values())],
  };
}

export async function listarIncidencias(u: UsuarioSesion, soloAbiertas: boolean): Promise<IncidenciaDTO[]> {
  const abiertas: Prisma.IncidenciaWhereInput = soloAbiertas ? { estado: { not: EstadoIncidencia.RESUELTA } } : {};
  const filas = await prisma.incidencia.findMany({
    where: { AND: [await filtroIncidencias(u), abiertas] }, include: { tipo: true }, orderBy: [{ reportadaEn: "desc" }, { id: "desc" }],
  });
  return aDTOs(filas);
}

type Previa = { estado: string; pedidoId: number | null; tipo: { nombre: string } };

/** RF-05.8: un rechazo resuelto sin reasignar (seguía ABIERTA) deja la ruta con el mismo transportista: se le avisa con la nota. */
async function avisarRechazoResuelto(previa: Previa, nota: string | undefined): Promise<void> {
  if (previa.tipo.nombre !== TIPO_RECHAZO || previa.estado !== EstadoIncidencia.ABIERTA || previa.pedidoId === null) return;
  const ruta = await rutaDePedidoVisible(previa.pedidoId, {});
  const camion = ruta && (await camionesPorPlaca([ruta.camionPlaca])).get(ruta.camionPlaca);
  if (!ruta || !camion) return;
  const asunto = `La ruta R-${pad4(ruta.id)} sigue a tu cargo`;
  await avisarTransportista(camion.transportistaId, { tipo: "RECHAZO", rutaId: ruta.id, asunto, texto: nota || "La plataforma no encontró otro camión para esta ruta." });
}

/** El AP la marca resuelta. Idempotente: si ya lo estaba, la devuelve sin cambios. */
export async function resolverIncidencia(u: UsuarioSesion, { id, nota }: { id: number; nota?: string }, ahora = new Date()): Promise<IncidenciaDTO> {
  // Se conserva la nota previa (p. ej. la de la reasignación, único registro del camión anterior).
  const previa = await prisma.incidencia.findUnique({ where: { id }, select: { notaResolucion: true, estado: true, pedidoId: true, tipo: { select: { nombre: true } } } });
  const notaResolucion = [previa?.notaResolucion, nota].filter(Boolean).join(" · ").slice(0, 255) || null;
  const { count } = await prisma.incidencia.updateMany({
    where: { id, estado: { not: EstadoIncidencia.RESUELTA } },
    data: { estado: EstadoIncidencia.RESUELTA, resueltaEn: ahora, notaResolucion, adminId: u.id },
  });
  if (count === 1 && previa) await avisarRechazoResuelto(previa, nota);
  return obtenerIncidencia(id);
}

export async function obtenerIncidencia(id: number): Promise<IncidenciaDTO> {
  const fila = await prisma.incidencia.findUnique({ where: { id }, include: { tipo: true } });
  if (!fila) throw new AppError(404, "Incidencia no encontrada");
  return (await aDTOs([fila]))[0];
}

export async function tiposIncidencia() {
  return prisma.tipoIncidencia.findMany({ where: { nombre: { not: TIPO_RECHAZO } }, select: { id: true, nombre: true, descripcion: true }, orderBy: { id: "asc" } });
}
