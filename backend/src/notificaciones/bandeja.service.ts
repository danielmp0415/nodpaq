import { prisma } from "../db.js";
import { filtroPedidos } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";

const ULTIMAS = 30;
const recientes = [{ fecha: "desc" as const }, { id: "desc" as const }];

/** La campana del cliente: las últimas notificaciones de los pedidos que el usuario ve (AC: la empresa; CL: su sucursal). */
async function bandejaCliente(u: UsuarioSesion) {
  const pedido = filtroPedidos(u);
  const { leidasHasta } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: u.id }, select: { leidasHasta: true } });
  const [filas, noLeidas] = await Promise.all([
    prisma.notificacion.findMany({ where: { pedido }, orderBy: [{ enviadaEn: "desc" }, { id: "desc" }], take: ULTIMAS }),
    prisma.notificacion.count({ where: { pedido, ...(leidasHasta && { enviadaEn: { gt: leidasHasta } }) } }),
  ]);
  const notificaciones = filas.map((n) => ({ id: n.id, tipo: n.tipo, mensaje: n.mensaje, pedidoId: n.pedidoId, rutaId: null, enviadaEn: n.enviadaEn.toISOString() }));
  return { notificaciones, noLeidas };
}

/** La del transportista y el conductor (RF-06.7): sus propios avisos, uno por usuario. */
async function bandejaTransporte(u: UsuarioSesion) {
  const { leidasHasta } = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: u.id }, select: { leidasHasta: true } });
  const where = { usuarioId: u.id };
  const [filas, noLeidas] = await Promise.all([
    prisma.avisoTransportista.findMany({ where, orderBy: recientes, take: ULTIMAS }),
    prisma.avisoTransportista.count({ where: { ...where, ...(leidasHasta && { fecha: { gt: leidasHasta } }) } }),
  ]);
  const notificaciones = filas.map((a) => ({ id: a.id, tipo: a.tipo, mensaje: a.mensaje, pedidoId: null, rutaId: a.rutaId, enviadaEn: a.fecha.toISOString() }));
  return { notificaciones, noLeidas };
}

export const bandejaDe = (u: UsuarioSesion) => (u.tabla === "transportista" ? bandejaTransporte(u) : bandejaCliente(u));

/** Lo leído es por usuario: otro de la misma organización sigue viendo las suyas sin leer. */
export async function marcarLeidas(u: UsuarioSesion, ahora = new Date()): Promise<void> {
  if (u.tabla === "transportista") await prisma.usuarioTransportista.update({ where: { id: u.id }, data: { leidasHasta: ahora } });
  else await prisma.usuarioCliente.update({ where: { id: u.id }, data: { leidasHasta: ahora } });
}
