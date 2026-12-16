import { prisma } from "../db.js";
import { AppError } from "../http/errores.js";
import { revocarSesiones } from "../core/auth/usuarios.js";
import { EstadoEmpresa, EstadoUsuario } from "../core/estados.js";
import { listarSucursales } from "../core/sucursales/sucursales.routes.js";

/** AP: todas las empresas cliente, las más nuevas primero, con cuántos usuarios y sucursales tienen. */
export async function listarEmpresas() {
  const filas = await prisma.empresa.findMany({
    orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
    include: { _count: { select: { usuarios: true, sucursales: true } } },
  });
  return filas.map((e) => ({
    id: e.id, nombre: e.nombre, nombreComercial: e.nombreComercial, rnc: e.rnc, contacto: e.contacto, correo: e.correo,
    estado: e.estado, creadoEn: e.creadoEn.toISOString(), usuarios: e._count.usuarios, sucursales: e._count.sucursales,
  }));
}

async function exigirEmpresa(id: number) {
  const e = await prisma.empresa.findUnique({ where: { id }, select: { id: true } });
  if (!e) throw new AppError(404, "Empresa no encontrada");
}

/** AP: los usuarios de una empresa (administradores y de sucursal) con su estado propio. */
export async function usuariosDeEmpresa(empresaId: number) {
  await exigirEmpresa(empresaId);
  const filas = await prisma.usuarioCliente.findMany({
    where: { empresaId }, orderBy: { id: "asc" },
    select: { id: true, nombre: true, correo: true, telefono: true, estado: true, tipoUsuario: { select: { nombre: true } }, sucursal: { select: { nombre: true } } },
  });
  return filas.map((u) => ({
    id: u.id, nombre: u.nombre, email: u.correo, telefono: u.telefono, activo: u.estado === EstadoUsuario.ACTIVO, bloqueado: u.estado === EstadoUsuario.BLOQUEADO,
    rol: u.tipoUsuario.nombre === "Cliente Administrador" ? ("ADMIN_CLIENTE" as const) : ("CLIENTE" as const), sucursal: u.sucursal?.nombre ?? null,
  }));
}

/** AP: las sucursales de una empresa, como las ve su administrador. */
export async function sucursalesDeEmpresa(empresaId: number) {
  await exigirEmpresa(empresaId);
  return listarSucursales({ empresaId });
}

/** Suspender deja fuera a todos sus usuarios al instante (requireAuth mira el estado de la empresa); reactivar los devuelve
 *  como estaban: el estado propio de cada usuario no se toca. Sus pedidos en curso siguen. */
export async function cambiarEstadoEmpresa(id: number, estado: EstadoEmpresa): Promise<void> {
  await exigirEmpresa(id);
  await prisma.empresa.update({ where: { id }, data: { estado } });
}

/** AP: bloquea o activa un usuario de empresa. Bloqueado, su empresa no puede reactivarlo; al bloquearlo se invalidan sus
 *  sesiones (si luego lo activan, los tokens viejos no vuelven a valer). */
export async function activarUsuarioDeEmpresa({ empresaId, id }: { empresaId: number; id: number }, activo: boolean): Promise<void> {
  const u = await prisma.usuarioCliente.findFirst({ where: { id, empresaId }, select: { id: true } });
  if (!u) throw new AppError(404, "Usuario no encontrado");
  await prisma.$transaction(async (tx) => {
    await tx.usuarioCliente.update({ where: { id }, data: { estado: activo ? EstadoUsuario.ACTIVO : EstadoUsuario.BLOQUEADO } });
    if (!activo) await revocarSesiones({ tabla: "cliente", id }, tx);
  });
}
