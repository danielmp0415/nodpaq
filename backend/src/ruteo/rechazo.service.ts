import { z } from "zod";
import { prisma } from "../db.js";
import { rutasVisibles } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { EstadoIncidencia, EstadoRuta, TIPO_RECHAZO } from "../core/estados.js";
import { pedidosDeRuta, rutasDePedidos } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { registrarEvento } from "../lib/registro.js";
import { pad4 } from "../notificaciones/notificaciones.service.js";
import { avisarAdmins } from "./incidencias.service.js";

// RF-05.8: el transportista avisa que no puede hacer una ruta programada. Queda una incidencia que pide reasignar; la ruta
// sigue a su cargo hasta que la plataforma la reasigne o la resuelva. No se avisa a los clientes.
export const esquemaRechazo = z.object({ motivo: z.string().trim().min(1).max(500) });

const abiertas = { estado: EstadoIncidencia.ABIERTA, tipo: { nombre: TIPO_RECHAZO } };

/** Rutas con un rechazo aún sin atender (de las de `rutaIds`). */
export async function rutasConRechazo(rutaIds: number[]): Promise<Set<number>> {
  if (rutaIds.length === 0) return new Set();
  const filas = await prisma.incidencia.findMany({ where: abiertas, select: { pedidoId: true } });
  const rutaDe = await rutasDePedidos(filas.flatMap((f) => (f.pedidoId === null ? [] : [f.pedidoId])));
  return new Set([...rutaDe.values()].filter((id) => rutaIds.includes(id)));
}

export async function rechazarRuta(u: UsuarioSesion, d: { rutaId: number; motivo: string }, ahora = new Date()): Promise<void> {
  const ruta = await prisma.ruta.findFirst({ where: { AND: [{ id: d.rutaId }, rutasVisibles(u)] } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  if (ruta.estado !== EstadoRuta.PROGRAMADA) throw new AppError(409, "Solo se puede avisar de una ruta programada que aún no sale");
  if ((await rutasConRechazo([ruta.id])).size > 0) throw new AppError(409, "Ya avisaste que no puedes hacer esta ruta");
  const [pedidoId] = await pedidosDeRuta(ruta.id);
  const tipo = await prisma.tipoIncidencia.findUniqueOrThrow({ where: { nombre: TIPO_RECHAZO } });
  await prisma.incidencia.create({
    data: { tipoId: tipo.id, pedidoId, detalle: d.motivo, requiereReasignacion: true, estado: EstadoIncidencia.ABIERTA, reportadaEn: ahora },
  });
  registrarEvento("ruta_rechazada", { ruta: ruta.id });
  const codigo = `R-${pad4(ruta.id)}`;
  await avisarAdmins({ asunto: `El transportista no puede hacer la ruta ${codigo}`, texto: [d.motivo, "", "Reasígnala desde Incidencias."].join("\n") });
}
