import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { baseInvitado, mapearUnico, verificarEmailLibre } from "../auth/auth.service.js";
import { invitarUsuario } from "../auth/recuperacion.service.js";
import { EstadoRuta, EstadoUsuario } from "../estados.js";

export type ConductorRuta = { nombre: string; telefono: string | null };

/** Nombre, teléfono y correo (de su usuario, si tiene) de cada conductor. */
export async function conductoresPorId(ids: number[]): Promise<Map<number, ConductorRuta & { email: string | null }>> {
  const filas = await prisma.conductor.findMany({ where: { id: { in: ids } }, include: { usuario: { select: { telefono: true, correo: true } } } });
  return new Map(filas.map((c) => [c.id, { nombre: c.nombre, telefono: c.usuario?.telefono ?? null, email: c.usuario?.correo ?? null }]));
}

export async function conductorDelTransportista(conductorId: number, transportistaId: number): Promise<boolean> {
  return (await prisma.conductor.count({ where: { id: conductorId, transportistaId, ...conductorHabilitado } })) > 0;
}

/** Conductores que pueden recibir rutas: sin usuario (alta antigua por SQL) o con el usuario activo. */
export const conductorHabilitado = { NOT: { usuario: { is: { estado: EstadoUsuario.INACTIVO } } } };

export type NuevoConductor = { nombre: string; cedula: string; licencia: string; email: string; telefono?: string | undefined };
type Alcance = { transportistaId: number; id: number };

export async function crearConductor(transportistaId: number, d: NuevoConductor): Promise<{ id: number }> {
  await verificarEmailLibre(d.email);
  const datos = await baseInvitado(d);
  try {
    const u = await prisma.usuarioTransportista.create({
      data: {
        ...datos,
        tipoUsuario: { connect: { nombre: "Conductor" } },
        transportista: { connect: { id: transportistaId } },
        conductor: { create: { transportistaId, nombre: d.nombre, cedula: d.cedula, licencia: d.licencia } },
      },
      select: { id: true, correo: true, conductorId: true, transportista: { select: { nombre: true } } },
    });
    await invitarUsuario({ tabla: "transportista", id: u.id }, { correo: u.correo, organizacion: u.transportista.nombre });
    return { id: u.conductorId! };
  } catch (e) {
    return mapearUnico(e);
  }
}

const PENDIENTES = [EstadoRuta.ABIERTA, EstadoRuta.PROGRAMADA, EstadoRuta.EN_CURSO];

export async function activarConductor({ transportistaId, id }: Alcance, activo: boolean): Promise<void> {
  const c = await prisma.conductor.findFirst({ where: { id, transportistaId }, select: { usuario: { select: { id: true } } } });
  if (!c) throw new AppError(404, "Conductor no encontrado");
  if (!c.usuario) throw new AppError(409, "Este conductor no tiene usuario");
  if (!activo && (await prisma.ruta.count({ where: { conductorId: id, estado: { in: PENDIENTES } } })) > 0) {
    throw new AppError(409, "Tiene rutas sin completar; reasígnalas antes de desactivarlo");
  }
  await prisma.usuarioTransportista.update({ where: { id: c.usuario.id }, data: { estado: activo ? EstadoUsuario.ACTIVO : EstadoUsuario.INACTIVO } });
}
