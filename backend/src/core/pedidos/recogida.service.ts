import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { sinNulo } from "../../http/validacion.js";
import { borrarImagen, guardarImagen, rutaImagen, type Imagen } from "../../lib/archivos.js";
import { codigoEntrega } from "../../lib/codigoEntrega.js";
import { avisarCreadores, pad4 } from "../../notificaciones/notificaciones.service.js";
import { recuperarAtraso } from "../../ruteo/atrasos.service.js";
import { completarParada } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido, EstadoRuta } from "../estados.js";
import { hechaEn, rutaDelConductor } from "./operacion.service.js";
import { obtenerPedidoVisible } from "./pedidos.service.js";

// RF-07.7: al recoger, el conductor cuenta los bultos y puede dejar nota y foto. Sin bultos (cola de una versión anterior) no queda evidencia.
// Multipart: los campos llegan como texto y no pasan por el control de express.json.
export const esquemaRecogida = z.object({
  hechaEn,
  bultos: z.coerce.number().int().min(0).max(100_000).optional(),
  nota: z.string().trim().max(255).refine(sinNulo).optional(),
}).optional();

export type Recogida = { pedidoId: number; bultos?: number; nota?: string; foto?: Buffer };
type Guardado = { d: Recogida; rutaId: number; foto: Imagen | null; ahora: Date };

async function guardarRecogida(tx: Prisma.TransactionClient, { d, rutaId, foto, ahora }: Guardado): Promise<boolean> {
  const { count } = await tx.pedido.updateMany({ where: { id: d.pedidoId, estado: EstadoPedido.PROGRAMADO }, data: { estado: EstadoPedido.EN_TRANSITO } });
  if (count !== 1) return false;
  if (d.bultos !== undefined) {
    await tx.confirmacionRecogida.create({ data: { pedidoId: d.pedidoId, bultos: d.bultos, nota: d.nota || null, foto: foto?.nombre ?? null, fecha: ahora } });
  }
  await completarParada(tx, { rutaId, pedidoId: d.pedidoId, tipo: "RECOGIDA" }, ahora);
  return true;
}

/** Los bultos del pedido; un conteo distinto exige nota. */
async function esperados(d: Recogida): Promise<{ bultos: number; versionCodigo: number }> {
  const p = await prisma.pedido.findUniqueOrThrow({ where: { id: d.pedidoId }, select: { bultos: true, versionCodigo: true } });
  if (d.bultos !== undefined && d.bultos !== p.bultos && !d.nota) throw new AppError(400, "Explica la diferencia de bultos");
  return p;
}

async function avisarRecogida(d: Recogida, { bultos, versionCodigo }: { bultos: number; versionCodigo: number }, ahora: Date): Promise<void> {
  const codigo = `PED-${pad4(d.pedidoId)}`;
  const diferencia = d.bultos !== undefined && d.bultos !== bultos ? [`Bultos recogidos: ${d.bultos} de ${bultos}`] : [];
  const evidencia = [...diferencia, ...(d.nota ? [`Nota del conductor: ${d.nota}`] : [])];
  const texto = [
    `Tu pedido ${codigo} ya va en camino.`, ...(evidencia.length > 0 ? ["", ...evidencia] : []), "",
    `Código de entrega: ${codigoEntrega(d.pedidoId, versionCodigo)}`,
    "Entrégale este código a quien reciba la mercancía; el conductor lo pedirá al entregar.",
  ].join("\n");
  await avisarCreadores({ pedidoIds: [d.pedidoId], tipo: "RECOGIDA", correo: { asunto: `Recogimos tu pedido ${codigo}`, texto }, ahora });
}

/** El conductor recoge el pedido: pasa a EN_TRANSITO, queda la evidencia y su parada hecha; luego se avisa al cliente. */
export async function confirmarRecogida(u: UsuarioSesion, d: Recogida, ahora = new Date()): Promise<void> {
  const ruta = await rutaDelConductor(u, d.pedidoId);
  if (ruta.estado === EstadoRuta.ABIERTA) throw new AppError(409, "La ruta aún no está cerrada");
  const pedido = await esperados(d);
  const foto = d.foto ? await guardarImagen(d.foto) : null;
  let guardado = false;
  try {
    guardado = await prisma.$transaction((tx) => guardarRecogida(tx, { d, rutaId: ruta.id, foto, ahora }));
  } finally {
    if (!guardado && foto) await borrarImagen(foto.nombre);
  }
  if (!guardado) throw new AppError(409, "El pedido ya fue recogido");
  await avisarRecogida(d, pedido, ahora);
  if (ruta.estado === EstadoRuta.PROGRAMADA) await recuperarAtraso(ruta.id, ahora); // esta recogida la arrancó
}

/** Foto de la recogida de un pedido visible para el usuario. */
export async function fotoDeRecogida(u: UsuarioSesion, pedidoId: number): Promise<{ ruta: string; tipo: string }> {
  await obtenerPedidoVisible(u, pedidoId);
  return archivoDeRecogida(pedidoId);
}

/** Sin revisar quién la pide: el llamador ya lo hizo. */
export async function archivoDeRecogida(pedidoId: number): Promise<{ ruta: string; tipo: string }> {
  const r = await prisma.confirmacionRecogida.findUnique({ where: { pedidoId }, select: { foto: true } });
  if (!r?.foto) throw new AppError(404, "El pedido no tiene foto de la recogida");
  return { ruta: rutaImagen(r.foto), tipo: r.foto.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" };
}
