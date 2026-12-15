import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { filtroPedidos, rutasVisibles } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { EstadoPedido, EstadoRuta } from "../core/estados.js";
import { AppError } from "../http/errores.js";

// Seguimiento sencillo: la última ubicación conocida del camión mientras la ruta está EN_CURSO, sin historial.
// Las coordenadas no se registran en ningún log (los logs llegan a Grafana).

export const esquemaPosicion = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict();
type Posicion = z.infer<typeof esquemaPosicion>;
export type PosicionDTO = Posicion & { actualizada: Date };

const noEncontrada = () => new AppError(404, "Ruta no encontrada");

/** Solo el conductor asignado y con la ruta en curso; cada envío reemplaza al anterior. */
export async function guardarPosicion(u: UsuarioSesion, rutaId: number, { lat, lng }: Posicion): Promise<void> {
  const ruta = await prisma.ruta.findFirst({ where: { id: rutaId, conductorId: u.conductorId ?? -1 }, select: { estado: true } });
  if (!ruta) throw noEncontrada();
  if (ruta.estado !== EstadoRuta.EN_CURSO) throw new AppError(409, "La ruta no está en curso");
  const datos = { lat, lng, fecha: new Date() };
  await prisma.posicionRuta.upsert({ where: { rutaId }, create: { rutaId, ...datos }, update: datos });
}

/** Al terminar la ruta (completada, cancelada o con otro camión) su posición deja de valer. */
export const olvidarPosicion = (tx: Prisma.TransactionClient, rutaId: number) => tx.posicionRuta.deleteMany({ where: { rutaId } });

async function posicionEnCurso(rutaId: number): Promise<PosicionDTO | null> {
  const p = await prisma.posicionRuta.findFirst({ where: { rutaId, ruta: { estado: EstadoRuta.EN_CURSO } } });
  return p && { lat: p.lat.toNumber(), lng: p.lng.toNumber(), actualizada: p.fecha };
}

const sinVer: string[] = [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO];

/** El cliente la ve desde que sale la ruta hasta que su pedido se entrega. Pedido ajeno: 404. */
export async function posicionDelPedido(u: UsuarioSesion, pedidoId: number): Promise<PosicionDTO | null> {
  const pedido = await prisma.pedido.findFirst({ where: { AND: [{ id: pedidoId }, filtroPedidos(u)] }, select: { rutaId: true, estado: true } });
  if (!pedido) throw new AppError(404, "Pedido no encontrado");
  if (pedido.rutaId === null || sinVer.includes(pedido.estado)) return null;
  return posicionEnCurso(pedido.rutaId);
}

/** Transportista dueño y plataforma. Ruta ajena: 404. */
export async function posicionDeRuta(u: UsuarioSesion, rutaId: number): Promise<PosicionDTO | null> {
  if ((await prisma.ruta.count({ where: { AND: [{ id: rutaId }, rutasVisibles(u)] } })) === 0) throw noEncontrada();
  return posicionEnCurso(rutaId);
}
