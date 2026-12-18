import { Prisma, type Reclamo } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { texto } from "../../http/validacion.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido, EstadoReclamo } from "../estados.js";
import { obtenerPedidoVisible } from "../pedidos/pedidos.service.js";
import { avisarEnCampana, pad4 } from "../../notificaciones/notificaciones.service.js";
import { avisarTransportista } from "../../notificaciones/transportista.service.js";
import { rutasVisibles } from "../alcance.js";
import { archivoDeEntrega } from "../pedidos/operacion.service.js";
import { CATEGORIA_FOTO } from "../pedidos/pedidos.service.js";
import { archivoDeRecogida } from "../pedidos/recogida.service.js";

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
  let r: Reclamo;
  try {
    r = await prisma.reclamo.create({ data: { pedidoId, ...datos, estado: EstadoReclamo.ABIERTO, creadoEn: ahora } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw yaExiste();
    throw e;
  }
  await avisarReclamo(r);
  return reclamoDTO(r);
}

/** RF-02.11: al transportista de la ruta, por correo y en la campana. avisarTransportista nunca lanza. */
async function avisarReclamo(r: Reclamo): Promise<void> {
  const p = await prisma.pedido.findUnique({ where: { id: r.pedidoId }, select: { rutaId: true, ruta: { select: { camion: { select: { transportistaId: true } } } } } });
  if (!p?.ruta) return;
  const codigo = `PED-${pad4(r.pedidoId)}`;
  await avisarTransportista(p.ruta.camion.transportistaId, {
    tipo: "RECLAMO", rutaId: p.rutaId ?? undefined, asunto: `Reclamo del cliente en el pedido ${codigo}`,
    texto: [r.detalle, "", "Respóndelo desde Reclamos: la plataforma lee tu respuesta antes de resolverlo."].join("\n"),
  });
}

/** AP: todos; AT: los de pedidos cuya ruta va en un camión suyo (RF-02.11). */
const visibles = (u: UsuarioSesion): Prisma.ReclamoWhereInput => (u.rol === "ADMIN_PLATAFORMA" ? {} : { pedido: { ruta: rutasVisibles(u) } });

const evidencia = {
  creadoPor: { select: { empresa: { select: { nombre: true } } } },
  recogida: { select: { bultos: true, nota: true, foto: true } },
  entrega: { select: { bultosCompletos: true, nota: true, _count: { select: { fotos: { where: { tipo: CATEGORIA_FOTO } } } } } },
} satisfies Prisma.PedidoSelect;
type Fila = Reclamo & { pedido: Prisma.PedidoGetPayload<{ select: typeof evidencia }> };

// La respuesta va aquí y no en reclamoDTO: ese lo recibe el cliente.
const listadoDTO = ({ pedido: { creadoPor, recogida, entrega }, ...r }: Fila) => ({
  ...reclamoDTO(r), pedidoId: r.pedidoId, codigo: `PED-${pad4(r.pedidoId)}`, empresa: creadoPor.empresa.nombre,
  respuesta: r.respuesta && r.respondidoEn ? { texto: r.respuesta, en: r.respondidoEn.toISOString() } : null,
  recogida: recogida && { bultos: recogida.bultos, nota: recogida.nota, tieneFoto: recogida.foto !== null },
  entrega: entrega && { bultosCompletos: entrega.bultosCompletos, nota: entrega.nota, tieneFoto: entrega._count.fotos > 0 },
});

/** Con el código del pedido, la empresa, la respuesta del transportista y la evidencia de la recogida y la entrega. */
export async function listarReclamos(u: UsuarioSesion, soloAbiertos: boolean) {
  const filas = await prisma.reclamo.findMany({
    where: { AND: [visibles(u), soloAbiertos ? { estado: EstadoReclamo.ABIERTO } : {}] },
    include: { pedido: { select: evidencia } },
    orderBy: [{ creadoEn: "asc" }, { id: "asc" }],
  });
  return filas.map(listadoDTO);
}

export const esquemaRespuesta = z.object({ texto: texto(500) });

/** RF-02.11: el transportista responde una vez, mientras el reclamo sigue abierto. */
export async function responderReclamo(u: UsuarioSesion, { id, texto }: { id: number; texto: string }, ahora = new Date()): Promise<void> {
  if (!(await prisma.reclamo.findFirst({ where: { AND: [{ id }, visibles(u)] }, select: { id: true } }))) throw new AppError(404, "Reclamo no encontrado");
  const { count } = await prisma.reclamo.updateMany({
    where: { id, estado: EstadoReclamo.ABIERTO, respuesta: null }, data: { respuesta: texto, respondidoEn: ahora },
  });
  if (count === 0) throw new AppError(409, "El reclamo ya tiene respuesta o está resuelto");
}

export const momentosFoto = z.enum(["recogida", "entrega"]);

/** Foto de la recogida o de la entrega del pedido de un reclamo que el usuario ve. */
export async function fotoDeReclamo(u: UsuarioSesion, { id, momento }: { id: number; momento: z.infer<typeof momentosFoto> }) {
  const r = await prisma.reclamo.findFirst({ where: { AND: [{ id }, visibles(u)] }, select: { pedidoId: true } });
  if (!r) throw new AppError(404, "Reclamo no encontrado");
  return momento === "recogida" ? archivoDeRecogida(r.pedidoId) : archivoDeEntrega(r.pedidoId);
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

/** Los abiertos que ve el transportista y aún no respondió (RF-02.11). */
export const reclamosPorResponder = (u: UsuarioSesion) =>
  prisma.reclamo.count({ where: { AND: [visibles(u), { estado: EstadoReclamo.ABIERTO, respuesta: null }] } });
