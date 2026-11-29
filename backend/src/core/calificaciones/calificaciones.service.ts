import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido } from "../estados.js";
import { obtenerPedidoVisible, type PedidoDTO } from "../pedidos/pedidos.service.js";

const nota = z.number().int().min(1).max(5);
export const esquemaCalificacion = z.object({
  notaConductor: nota,
  notaServicio: nota,
  comentario: z.string().trim().max(500).optional().transform((c) => c || null),
});
export type NuevaCalificacion = z.infer<typeof esquemaCalificacion>;

const redondear = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

// shortcut: dos calificaciones simultáneas del mismo transportista pueden dejar el promedio sin una; se corrige con la siguiente
async function actualizarPromedio(tx: Prisma.TransactionClient, transportistaId: number): Promise<void> {
  const { _avg } = await tx.calificacion.aggregate({ where: { conductor: { transportistaId } }, _avg: { notaConductor: true, notaServicio: true } });
  const promedio = ((_avg.notaConductor ?? 0) + (_avg.notaServicio ?? 0)) / 2;
  await tx.transportista.update({ where: { id: transportistaId }, data: { calificacion: redondear(promedio) } });
}

/** RF-02.6: el cliente califica una sola vez su pedido entregado (conductor y servicio, 1 a 5). */
export async function calificarPedido(u: UsuarioSesion, pedidoId: number, datos: NuevaCalificacion): Promise<PedidoDTO> {
  const pedido = await obtenerPedidoVisible(u, pedidoId);
  if (pedido.estado !== EstadoPedido.ENTREGADO) throw new AppError(409, "Solo se puede calificar un pedido entregado");
  if (pedido.calificacion) throw new AppError(409, "Este pedido ya fue calificado");
  // El conductor de la ruta ya no cambia una vez iniciada, así que es quien entregó el pedido.
  const { ruta } = await prisma.pedido.findUniqueOrThrow({
    where: { id: pedidoId }, select: { ruta: { select: { conductorId: true, conductor: { select: { transportistaId: true } } } } },
  });
  if (!ruta) throw new AppError(409, "El pedido no tiene ruta");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.calificacion.create({ data: { pedidoId, conductorId: ruta.conductorId, ...datos } });
      await actualizarPromedio(tx, ruta.conductor.transportistaId);
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError(409, "Este pedido ya fue calificado");
    throw e;
  }
  return obtenerPedidoVisible(u, pedidoId);
}

export type PromedioConductor = { conductor: number | null; servicio: number | null; total: number };

/** Promedios por conductor de un transportista. */
export async function promediosPorConductor(transportistaId: number): Promise<Map<number, PromedioConductor>> {
  const filas = await prisma.calificacion.groupBy({
    by: ["conductorId"], where: { conductor: { transportistaId } }, _avg: { notaConductor: true, notaServicio: true }, _count: true,
  });
  return new Map(filas.map((f) => [f.conductorId, { conductor: redondear(f._avg.notaConductor), servicio: redondear(f._avg.notaServicio), total: f._count }]));
}

const incluirLista = {
  conductor: { select: { nombre: true, transportista: { select: { nombre: true } } } },
  pedido: { select: { creadoPor: { select: { empresa: { select: { nombre: true } } } } } },
} satisfies Prisma.CalificacionInclude;
type FilaLista = Prisma.CalificacionGetPayload<{ include: typeof incluirLista }>;

const aLista = (c: FilaLista, verTodo: boolean) => ({
  id: c.id, pedidoId: c.pedidoId, fecha: c.creadaEn.toISOString(), conductor: c.conductor.nombre,
  notaConductor: c.notaConductor, notaServicio: c.notaServicio, comentario: c.comentario,
  // El transportista no sabe qué empresa calificó; la plataforma ve todo.
  ...(verTodo ? { empresa: c.pedido.creadoPor.empresa.nombre, transportista: c.conductor.transportista.nombre } : {}),
});

/** Últimas calificaciones: las de sus conductores para el transportista, todas para la plataforma. */
export async function listarCalificaciones(u: UsuarioSesion) {
  const verTodo = u.rol === "ADMIN_PLATAFORMA";
  const where: Prisma.CalificacionWhereInput = verTodo ? {} : { conductor: { transportistaId: u.transportistaId ?? -1 } };
  const filas = await prisma.calificacion.findMany({ where, include: incluirLista, orderBy: [{ creadaEn: "desc" }, { id: "desc" }], take: 50 });
  return filas.map((c) => aLista(c, verTodo));
}
