import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { crearInvitado, yaInvitado, type Persona } from "../auth/invitacion.js";
import { reenviarInvitacion } from "../auth/recuperacion.service.js";
import { revocarSesiones } from "../auth/usuarios.js";
import { EstadoSucursal, EstadoUsuario } from "../estados.js";

export type NuevoOperador = Persona & { sucursalId: number };
export type CambioOperador = { sucursalId?: number | undefined; activo?: boolean | undefined };
type Alcance = { empresaId: number; id: number };

const select = { id: true, nombre: true, correo: true, telefono: true, estado: true, sucursal: { select: { id: true, nombre: true } } } satisfies Prisma.UsuarioClienteSelect;
type Fila = Prisma.UsuarioClienteGetPayload<{ select: typeof select }>;

const dto = (u: Fila) => ({ id: u.id, nombre: u.nombre, email: u.correo, telefono: u.telefono, activo: u.estado === EstadoUsuario.ACTIVO, estado: u.estado, sucursal: u.sucursal });
const operador = { tipoUsuario: { nombre: "Cliente Operador" } };

export async function listarOperadores(empresaId: number) {
  const filas = await prisma.usuarioCliente.findMany({ where: { empresaId, ...operador }, select, orderBy: { id: "asc" } });
  return filas.map(dto);
}

async function exigirSucursal(empresaId: number, sucursalId: number): Promise<void> {
  const s = await prisma.sucursal.findFirst({ where: { id: sucursalId, empresaId }, select: { estado: true } });
  if (!s) throw new AppError(404, "Sucursal no encontrada");
  if (s.estado !== EstadoSucursal.ACTIVA) throw new AppError(409, "La sucursal está inactiva: actívala antes de asignarle usuarios");
}

export async function crearOperador(empresaId: number, d: NuevoOperador) {
  await exigirSucursal(empresaId, d.sucursalId);
  return crearInvitado(d, async (datos) => {
    const u = await prisma.usuarioCliente.create({
      data: { ...datos, empresa: { connect: { id: empresaId } }, sucursal: { connect: { id: d.sucursalId } }, tipoUsuario: { connect: { nombre: "Cliente Operador" } } },
      select: { ...select, empresa: { select: { nombre: true, nombreComercial: true } } },
    });
    return { ref: { tabla: "cliente", id: u.id }, organizacion: u.empresa.nombreComercial ?? u.empresa.nombre, valor: dto(u) };
  });
}

/** Reenvía la invitación de un operador de esta empresa. */
export async function reinvitarOperador({ empresaId, id }: Alcance): Promise<void> {
  if (!(await prisma.usuarioCliente.findFirst({ where: { id, empresaId, ...operador }, select: { id: true } }))) throw new AppError(404, "Usuario no encontrado");
  await reenviarInvitacion({ tabla: "cliente", id });
}

const bloqueado = () => new AppError(409, "La plataforma bloqueó a este usuario; solo ella puede reactivarlo");

export async function cambiarOperador({ empresaId, id }: Alcance, d: CambioOperador) {
  const actual = await prisma.usuarioCliente.findFirst({ where: { id, empresaId, ...operador } });
  if (!actual) throw new AppError(404, "Usuario no encontrado");
  if (d.activo === true && actual.estado === EstadoUsuario.INVITADO) throw yaInvitado();
  if (d.sucursalId !== undefined) await exigirSucursal(empresaId, d.sucursalId);
  const estado = d.activo === undefined ? undefined : d.activo ? EstadoUsuario.ACTIVO : EstadoUsuario.INACTIVO;
  return prisma.$transaction(async (tx) => {
    // Condicional: si la plataforma lo bloquea entre la lectura y aquí, no se escribe (sin carrera).
    const { count } = await tx.usuarioCliente.updateMany({
      where: { id, ...(estado !== undefined && { estado: { not: EstadoUsuario.BLOQUEADO } }) }, data: { sucursalId: d.sucursalId, estado },
    });
    if (count === 0) throw bloqueado();
    // shortcut: la sucursal viaja en el token y por eso se revoca la sesión; si molesta, que requireAuth la lea de la fila.
    // Al desactivar también: si luego lo reactivan, sus tokens viejos no deben volver a valer.
    const cambiaSucursal = d.sucursalId !== undefined && d.sucursalId !== actual.sucursalId;
    if (cambiaSucursal || estado === EstadoUsuario.INACTIVO) {
      await revocarSesiones({ tabla: "cliente", id }, tx);
      await tx.sucursal.updateMany({ where: { encargadoId: id }, data: { encargadoId: null } }); // el encargado es un activo de esa sucursal
    }
    return dto(await tx.usuarioCliente.findUniqueOrThrow({ where: { id }, select }));
  });
}
