import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { posicionEnCurso } from "../../ruteo/seguimiento.js";
import { sha256 } from "../auth/codigos.js";
import { EstadoPedido } from "../estados.js";

// Enlace para quien recibe: token aleatorio de 32 bytes que solo viaja en su correo; se guarda su sha256.
const VIGENCIA_TRAS_ENTREGA_MS = 24 * 60 * 60_000;
export const esquemaToken = z.object({ token: z.string().regex(/^[\w-]{43}$/) });

/** Crea (o reemplaza) el enlace de seguimiento del pedido y devuelve el token en claro. Con `correo`, solo si ese
 * sigue siendo el de quien recibe (si cambió mientras tanto, null: el enlace no debe llegar al anterior). */
export async function nuevoTokenSeguimiento(pedidoId: number, correo?: string): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const { count } = await prisma.pedido.updateMany({
    where: { id: pedidoId, ...(correo !== undefined && { destinatarioCorreo: correo }) }, data: { seguimientoHash: sha256(token) },
  });
  return count === 1 ? token : null;
}

const noEncontrado = () => new AppError(404, "Este enlace de seguimiento no existe o ya venció");

const seleccion = {
  id: true, estado: true, rutaId: true, entregaInicio: true, entregaFin: true, creadoPor: { select: { empresa: { select: { nombre: true } } } },
  entrega: { select: { confirmadaEn: true } }, intento: { select: { fecha: true } }, paradas: { where: { tipo: "ENTREGA" }, select: { horaEstimada: true } },
} satisfies Prisma.PedidoSelect;
type Fila = Prisma.PedidoGetPayload<{ select: typeof seleccion }>;

/** Vence 24 h después de la entrega o del intento fallido: a quien recibe ya no le queda nada que esperar. */
function vencido(f: Fila, ahora: Date): boolean {
  const fin = f.entrega?.confirmadaEn ?? f.intento?.fecha;
  return fin !== undefined && ahora.getTime() - fin.getTime() > VIGENCIA_TRAS_ENTREGA_MS;
}
const ventanaEntrega = ({ entregaInicio: i, entregaFin: f }: Fila) => (i && f ? { inicio: i.toISOString(), fin: f.toISOString() } : null);
const posicionSiEnCamino = ({ estado, rutaId }: Fila) => (estado === EstadoPedido.EN_TRANSITO && rutaId !== null ? posicionEnCurso(rutaId) : null);

/** Lo justo para esperar la carga: sin precio, código de entrega, direcciones ni otras paradas. */
export async function seguimientoPublico(token: string, ahora = new Date()) {
  const p = await prisma.pedido.findUnique({ where: { seguimientoHash: sha256(token) }, select: seleccion });
  if (!p || vencido(p, ahora)) throw noEncontrado();
  return {
    codigo: `PED-${String(p.id).padStart(4, "0")}`, estado: p.estado, empresa: p.creadoPor.empresa.nombre,
    horaEstimadaEntrega: p.paradas[0]?.horaEstimada?.toISOString() ?? null, entregadoEn: p.entrega?.confirmadaEn.toISOString() ?? null,
    ventanaEntrega: ventanaEntrega(p),
    posicion: await posicionSiEnCamino(p),
  };
}
