import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { fechaLocal } from "../../lib/fechas.js";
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
  conductor: { select: { nombre: true, transportista: { select: { id: true, nombre: true } } } },
  pedido: { select: { creadoPor: { select: { empresa: { select: { id: true, nombre: true } } } } } },
} satisfies Prisma.CalificacionInclude;
type FilaLista = Prisma.CalificacionGetPayload<{ include: typeof incluirLista }>;

const aLista = (c: FilaLista, verTodo: boolean) => ({
  id: c.id, pedidoId: c.pedidoId, fecha: c.creadaEn.toISOString(), conductor: c.conductor.nombre,
  notaConductor: c.notaConductor, notaServicio: c.notaServicio, comentario: c.comentario,
  // El transportista no sabe qué empresa calificó; la plataforma ve todo.
  ...(verTodo ? {
    empresa: c.pedido.creadoPor.empresa.nombre, empresaId: c.pedido.creadoPor.empresa.id,
    transportista: c.conductor.transportista.nombre, transportistaId: c.conductor.transportista.id,
  } : {}),
});

/** Últimas calificaciones: las de sus conductores para el transportista, todas para la plataforma. */
export async function listarCalificaciones(u: UsuarioSesion) {
  const verTodo = u.rol === "ADMIN_PLATAFORMA";
  const where: Prisma.CalificacionWhereInput = verTodo ? {} : { conductor: { transportistaId: u.transportistaId ?? -1 } };
  const filas = await prisma.calificacion.findMany({ where, include: incluirLista, orderBy: [{ creadaEn: "desc" }, { id: "desc" }], take: 50 });
  return filas.map((c) => aLista(c, verTodo));
}

const MESES = 6;
const claveMes = (d: Date) => fechaLocal(d).slice(0, 7);
const promedio = (xs: number[]) => (xs.length ? redondear(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
type Nota = { creadaEn: Date; notaConductor: number; notaServicio: number };

function resumir([id, { nombre, notas }]: [number, { nombre: string; notas: Nota[] }], meses: string[]) {
  return {
    id, nombre, total: notas.length,
    conductor: promedio(notas.map((n) => n.notaConductor)), servicio: promedio(notas.map((n) => n.notaServicio)),
    // Por mes, la nota combinada (conductor y servicio por igual, como el promedio del transportista).
    porMes: meses.map((m) => promedio(notas.filter((n) => claveMes(n.creadaEn) === m).map((n) => (n.notaConductor + n.notaServicio) / 2))),
  };
}

// shortcut: agrupa en memoria 6 meses de calificaciones; con decenas de miles, pasar a GROUP BY date_trunc en SQL
/** Plataforma: promedios por transportista de los últimos 6 meses y su evolución mes a mes (meses del más viejo al actual). */
export async function evolucionCalificaciones(ahora = new Date()) {
  const inicios = Array.from({ length: MESES }, (_, i) => new Date(ahora.getFullYear(), ahora.getMonth() - (MESES - 1 - i), 1));
  const meses = inicios.map(claveMes);
  const filas = await prisma.calificacion.findMany({
    where: { creadaEn: { gte: inicios[0] } },
    select: { creadaEn: true, notaConductor: true, notaServicio: true, conductor: { select: { transportista: { select: { id: true, nombre: true } } } } },
  });
  const grupos = new Map<number, { nombre: string; notas: Nota[] }>();
  for (const { conductor: { transportista: t }, ...nota } of filas) {
    const g = grupos.get(t.id) ?? { nombre: t.nombre, notas: [] };
    g.notas.push(nota);
    grupos.set(t.id, g);
  }
  const transportistas = [...grupos].map((g) => resumir(g, meses));
  return { meses, transportistas: transportistas.sort((a, b) => a.nombre.localeCompare(b.nombre)) };
}
