import { prisma } from "../db.js";
import { filtroPedidos } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";

const ULTIMAS = 30;

/** La campana: las últimas notificaciones de los pedidos que el usuario ve (AC: la empresa; CL: su sucursal). */
export async function bandejaDe(u: UsuarioSesion) {
  const pedido = filtroPedidos(u);
  const { leidasHasta } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: u.id }, select: { leidasHasta: true } });
  const [filas, noLeidas] = await Promise.all([
    prisma.notificacion.findMany({ where: { pedido }, orderBy: [{ enviadaEn: "desc" }, { id: "desc" }], take: ULTIMAS }),
    prisma.notificacion.count({ where: { pedido, ...(leidasHasta && { enviadaEn: { gt: leidasHasta } }) } }),
  ]);
  const notificaciones = filas.map((n) => ({ id: n.id, tipo: n.tipo, mensaje: n.mensaje, pedidoId: n.pedidoId, enviadaEn: n.enviadaEn.toISOString() }));
  return { notificaciones, noLeidas };
}

/** Lo leído es por usuario: otro de la misma empresa sigue viendo las suyas sin leer. */
export async function marcarLeidas(u: UsuarioSesion, ahora = new Date()): Promise<void> {
  await prisma.usuarioCliente.update({ where: { id: u.id }, data: { leidasHasta: ahora } });
}
