import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { sinNulo } from "../../http/validacion.js";
import { borrarImagen, guardarImagen, rutaImagen, type Imagen } from "../../lib/archivos.js";
import { avisarCreadores, horaLocal, pad4 } from "../../notificaciones/notificaciones.service.js";
import { cobrarYLiquidarRuta } from "../../pagos/liquidaciones.service.js";
import { completarParada } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido } from "../estados.js";
import { hechaEn, horaDeEntrega, rutaDelConductor } from "./operacion.service.js";
import { obtenerPedidoVisible } from "./pedidos.service.js";
import { pedidosDeRuta } from "./pedidos.consultas.js";

// RF-07.6: la carga que no se pudo entregar vuelve al punto de recogida al final de la misma ruta y se cobra completa.
const MOTIVOS = { AUSENTE: "el destinatario no estaba", RECHAZADO: "el destinatario rechazó la carga", DIRECCION: "la dirección es incorrecta", OTRO: "" } as const;
export type MotivoNoEntrega = keyof typeof MOTIVOS;

const nota = z.string().trim().max(255).refine(sinNulo).optional(); // multipart: no pasa por el control de express.json
export const esquemaNoEntrega = z.object({ hechaEn, motivo: z.enum(["AUSENTE", "RECHAZADO", "DIRECCION", "OTRO"]), nota })
  .refine((d) => d.motivo !== "OTRO" || !!d.nota, { message: "Explica por qué no se pudo entregar", path: ["nota"] });
export const esquemaDevolucion = z.object({ hechaEn, recibidoPor: z.string().trim().min(1).max(100) });

export type NoEntrega = { pedidoId: number; motivo: MotivoNoEntrega; nota?: string; foto?: Buffer };
type Guardado = { d: NoEntrega; rutaId: number; foto: Imagen | null; ahora: Date };

/** La devolución se agrega antes de marcar hecha la entrega: si no, la ruta se completaría sola. */
async function guardarNoEntrega(tx: Prisma.TransactionClient, { d, rutaId, foto, ahora }: Guardado): Promise<boolean> {
  const { count } = await tx.pedido.updateMany({ where: { id: d.pedidoId, estado: EstadoPedido.EN_TRANSITO }, data: { estado: EstadoPedido.EN_DEVOLUCION } });
  if (count === 0) return false;
  await tx.intentoEntrega.create({ data: { pedidoId: d.pedidoId, motivo: d.motivo, nota: d.nota || null, foto: foto?.nombre ?? null, fecha: ahora } });
  const { _max } = await tx.paradaRuta.aggregate({ where: { pedidoId: { in: await pedidosDeRuta(rutaId, tx) } }, _max: { orden: true } });
  await tx.paradaRuta.create({ data: { pedidoId: d.pedidoId, tipo: "DEVOLUCION", orden: (_max.orden ?? 0) + 1 } });
  await completarParada(tx, { rutaId, pedidoId: d.pedidoId, tipo: "ENTREGA" }, ahora);
  return true;
}

async function avisarNoEntrega(d: NoEntrega, foto: Imagen | null, ahora: Date): Promise<void> {
  const codigo = `PED-${pad4(d.pedidoId)}`;
  const motivo = d.motivo === "OTRO" ? d.nota : MOTIVOS[d.motivo];
  const texto = [
    `No pudimos entregar tu pedido ${codigo} a las ${horaLocal(ahora)}: ${motivo}.`, ...(d.nota && d.motivo !== "OTRO" ? [`Nota: ${d.nota}`] : []), "",
    "La carga vuelve al punto de recogida al final de la ruta. El envío se cobra completo; si quieres otro intento, crea un pedido nuevo.",
  ].join("\n");
  const adjuntos = foto ? [{ nombre: foto.nombre, ruta: rutaImagen(foto.nombre) }] : [];
  await avisarCreadores({ pedidoIds: [d.pedidoId], tipo: "NO_ENTREGADO", correo: { asunto: `No pudimos entregar tu pedido ${codigo}`, texto, adjuntos }, ahora });
}

/** El conductor no pudo entregar: el pedido pasa a EN_DEVOLUCION y la ruta suma la vuelta al origen. Mismo patrón que la entrega. */
export async function registrarNoEntrega(u: UsuarioSesion, d: NoEntrega, hora = new Date()): Promise<void> {
  const ruta = await rutaDelConductor(u, d.pedidoId);
  const ahora = await horaDeEntrega(d.pedidoId, hora);
  const foto = d.foto ? await guardarImagen(d.foto) : null;
  let guardado = false;
  try {
    guardado = await prisma.$transaction((tx) => guardarNoEntrega(tx, { d, rutaId: ruta.id, foto, ahora }));
  } finally {
    if (!guardado && foto) await borrarImagen(foto.nombre);
  }
  if (!guardado) throw new AppError(409, "El pedido no está en tránsito");
  await avisarNoEntrega(d, foto, ahora);
}

/** La carga volvió al origen: DEVUELTO, parada hecha y, si era la última, la ruta se completa, se cobra y se liquida. */
export async function confirmarDevolucion(u: UsuarioSesion, d: { pedidoId: number; recibidoPor: string }, ahora = new Date()): Promise<void> {
  const ruta = await rutaDelConductor(u, d.pedidoId);
  const devuelto = await prisma.$transaction(async (tx) => {
    const { count } = await tx.pedido.updateMany({ where: { id: d.pedidoId, estado: EstadoPedido.EN_DEVOLUCION }, data: { estado: EstadoPedido.DEVUELTO } });
    if (count === 0) return false;
    await tx.intentoEntrega.update({ where: { pedidoId: d.pedidoId }, data: { devueltoA: d.recibidoPor, devueltoEn: ahora } });
    await completarParada(tx, { rutaId: ruta.id, pedidoId: d.pedidoId, tipo: "DEVOLUCION" }, ahora);
    return true;
  });
  if (!devuelto) throw new AppError(409, "El pedido no está en devolución");
  const codigo = `PED-${pad4(d.pedidoId)}`;
  const texto = `La carga de tu pedido ${codigo} volvió al punto de recogida a las ${horaLocal(ahora)}. La recibió: ${d.recibidoPor}.`;
  await avisarCreadores({ pedidoIds: [d.pedidoId], tipo: "DEVUELTO", correo: { asunto: `Devolvimos la carga de tu pedido ${codigo}`, texto }, ahora });
  await cobrarYLiquidarRuta(ruta.id);
}

/** Foto del intento fallido de un pedido visible para el usuario. */
export async function fotoDeIntento(u: UsuarioSesion, pedidoId: number): Promise<{ ruta: string; tipo: string }> {
  await obtenerPedidoVisible(u, pedidoId);
  const intento = await prisma.intentoEntrega.findUnique({ where: { pedidoId }, select: { foto: true } });
  if (!intento?.foto) throw new AppError(404, "El pedido no tiene foto del intento");
  return { ruta: rutaImagen(intento.foto), tipo: intento.foto.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" };
}
