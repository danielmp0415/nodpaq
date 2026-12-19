import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { crearInvitado, yaInvitado, type Persona } from "../auth/invitacion.js";
import { reenviarInvitacion } from "../auth/recuperacion.service.js";
import { EstadoRuta, EstadoUsuario } from "../estados.js";
import { vencidoEl } from "./vencimientos.js";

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
export const conductorHabilitado = { NOT: { usuario: { is: { estado: { not: EstadoUsuario.ACTIVO } } } } };

export type NuevoConductor = Persona & { cedula: string; licencia: string; vencimientoLicencia: Date };
type Alcance = { transportistaId: number; id: number };

export async function crearConductor(transportistaId: number, d: NuevoConductor): Promise<{ id: number }> {
  return crearInvitado(d, async (datos) => {
    const u = await prisma.usuarioTransportista.create({
      data: {
        ...datos,
        tipoUsuario: { connect: { nombre: "Conductor" } },
        transportista: { connect: { id: transportistaId } },
        conductor: { create: { transportistaId, nombre: d.nombre, cedula: d.cedula, licencia: d.licencia, vencimientoLicencia: d.vencimientoLicencia } },
      },
      select: { id: true, conductorId: true, transportista: { select: { nombre: true } } },
    });
    return { ref: { tabla: "transportista", id: u.id }, organizacion: u.transportista.nombre, valor: { id: u.conductorId! } };
  });
}

/** RF-05.9: la licencia ya no vale el día local de `dia`. */
export async function licenciaVencida(conductorId: number, dia: Date): Promise<boolean> {
  return (await prisma.conductor.count({ where: { id: conductorId, vencimientoLicencia: vencidoEl(dia) } })) > 0;
}

export async function guardarVencimientoLicencia({ transportistaId, id }: Alcance, vencimientoLicencia: Date): Promise<void> {
  const { count } = await prisma.conductor.updateMany({ where: { id, transportistaId }, data: { vencimientoLicencia } });
  if (count === 0) throw new AppError(404, "Conductor no encontrado");
}

async function usuarioDelConductor({ transportistaId, id }: Alcance) {
  const c = await prisma.conductor.findFirst({ where: { id, transportistaId }, select: { usuario: { select: { id: true, estado: true } } } });
  if (!c) throw new AppError(404, "Conductor no encontrado");
  if (!c.usuario) throw new AppError(409, "Este conductor no tiene usuario");
  return { usuario: c.usuario };
}

/** Reenvía la invitación del usuario del conductor (solo de este transportista). */
export async function reinvitarConductor(alcance: Alcance): Promise<void> {
  const { usuario } = await usuarioDelConductor(alcance);
  await reenviarInvitacion({ tabla: "transportista", id: usuario.id });
}

const PENDIENTES = [EstadoRuta.ABIERTA, EstadoRuta.PROGRAMADA, EstadoRuta.EN_CURSO];

export async function activarConductor({ transportistaId, id }: Alcance, activo: boolean): Promise<void> {
  const c = await usuarioDelConductor({ transportistaId, id });
  if (activo && c.usuario.estado === EstadoUsuario.INVITADO) throw yaInvitado();
  if (!activo && (await prisma.ruta.count({ where: { conductorId: id, estado: { in: PENDIENTES } } })) > 0) {
    throw new AppError(409, "Tiene rutas sin completar; reasígnalas antes de desactivarlo");
  }
  // Al desactivar se invalidan sus tokens: si luego lo reactivan, los viejos no deben volver a valer.
  const data = activo ? { estado: EstadoUsuario.ACTIVO } : { estado: EstadoUsuario.INACTIVO, versionSesion: { increment: 1 } };
  // Condicional: si la plataforma lo bloqueó (aunque sea entre la lectura y aquí), no se toca.
  const { count } = await prisma.usuarioTransportista.updateMany({ where: { id: c.usuario.id, estado: { not: EstadoUsuario.BLOQUEADO } }, data });
  if (count === 0) throw new AppError(409, "La plataforma bloqueó a este conductor; solo ella puede reactivarlo");
}
