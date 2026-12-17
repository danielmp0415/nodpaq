import { Prisma, type Reclamo } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { texto } from "../../http/validacion.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido, EstadoReclamo } from "../estados.js";
import { obtenerPedidoVisible } from "../pedidos/pedidos.service.js";
import { avisarEnCampana, pad4 } from "../../notificaciones/notificaciones.service.js";

// RF-02.9: lo abre el cliente hasta 72 h después de la entrega; la plataforma lo cierra con una nota. Sin reembolso.
const PLAZO_MS = 72 * 60 * 60_000;
export const esquemaReclamo = z.object({ tipo: z.enum(["FALTANTE", "DANO", "OTRO"]), detalle: texto(500) });
export type NuevoReclamo = z.infer<typeof esquemaReclamo>;
export const esquemaResolucion = z.object({ nota: texto(255) });

export const reclamoDTO = (r: Reclamo) => ({
  id: r.id, tipo: r.tipo, detalle: r.detalle, estado: r.estado, creadoEn: r.creadoEn.toISOString(),
  resueltoEn: r.resueltoEn?.toISOString() ?? null, notaResolucion: r.notaResolucion,
});
export type ReclamoDTO = ReturnType<typeof reclamoDTO>;

const yaExiste = () => new AppError(409, "Este pedido ya tiene un reclamo");

export async function abrirReclamo(u: UsuarioSesion, { pedidoId, ...datos }: NuevoReclamo & { pedidoId: number }, ahora = new Date()): Promise<ReclamoDTO> {
  const p = await obtenerPedidoVisible(u, pedidoId); // 404 si es ajeno
  if (p.estado !== EstadoPedido.ENTREGADO || !p.entrega) throw new AppError(409, "Solo se puede reclamar un pedido entregado");
  if (ahora.getTime() - new Date(p.entrega.en).getTime() > PLAZO_MS) throw new AppError(409, "El plazo para reclamar (72 h después de la entrega) ya venció");
  if (p.reclamo) throw yaExiste();
  try {
    return reclamoDTO(await prisma.reclamo.create({ data: { pedidoId, ...datos, estado: EstadoReclamo.ABIERTO, creadoEn: ahora } }));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw yaExiste();
    throw e;
  }
}

/** Para la plataforma: con el código del pedido y la empresa. */
export async function listarReclamos(soloAbiertos: boolean) {
  const filas = await prisma.reclamo.findMany({
    where: soloAbiertos ? { estado: EstadoReclamo.ABIERTO } : {},
    include: { pedido: { select: { creadoPor: { select: { empresa: { select: { nombre: true } } } } } } },
    orderBy: [{ creadoEn: "asc" }, { id: "asc" }],
  });
  return filas.map(({ pedido, ...r }) => ({
    ...reclamoDTO(r), pedidoId: r.pedidoId, codigo: `PED-${String(r.pedidoId).padStart(4, "0")}`, empresa: pedido.creadoPor.empresa.nombre,
  }));
}

/** Solo uno abierto pasa a RESUELTO (dos admins a la vez: el segundo recibe 409). */
export async function resolverReclamo(u: UsuarioSesion, { id, nota }: { id: number; nota: string }, ahora = new Date()): Promise<ReclamoDTO> {
  const { count } = await prisma.reclamo.updateMany({
    where: { id, estado: EstadoReclamo.ABIERTO }, data: { estado: EstadoReclamo.RESUELTO, resueltoEn: ahora, notaResolucion: nota, adminId: u.id },
  });
  const r = await prisma.reclamo.findUnique({ where: { id } });
  if (!r) throw new AppError(404, "Reclamo no encontrado");
  if (count === 0) throw new AppError(409, "El reclamo ya estaba resuelto");
  await avisarEnCampana({ pedidoId: r.pedidoId, tipo: "RECLAMO_RESUELTO", mensaje: `Resolvimos tu reclamo del pedido PED-${pad4(r.pedidoId)}: ${nota}`, ahora });
  return reclamoDTO(r);
}

export const reclamosAbiertos = () => prisma.reclamo.count({ where: { estado: EstadoReclamo.ABIERTO } });
