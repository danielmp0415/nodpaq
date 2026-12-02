import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { baseInvitado, mapearUnico, verificarEmailLibre } from "../auth/auth.service.js";
import { invitarUsuario } from "../auth/recuperacion.service.js";
import { revocarSesiones } from "../auth/usuarios.js";
import { EstadoUsuario } from "../estados.js";

export type NuevoOperador = { nombre: string; email: string; telefono?: string | undefined; sucursalId: number };
export type CambioOperador = { sucursalId?: number | undefined; activo?: boolean | undefined };
type Alcance = { empresaId: number; id: number };

const select = { id: true, nombre: true, correo: true, telefono: true, estado: true, sucursal: { select: { id: true, nombre: true } } };
type Fila = { id: number; nombre: string; correo: string; telefono: string | null; estado: string; sucursal: { id: number; nombre: string } | null };

const dto = (u: Fila) => ({ id: u.id, nombre: u.nombre, email: u.correo, telefono: u.telefono, activo: u.estado === EstadoUsuario.ACTIVO, sucursal: u.sucursal });
const operador = { tipoUsuario: { nombre: "Cliente Operador" } };

export async function listarOperadores(empresaId: number) {
  const filas = await prisma.usuarioCliente.findMany({ where: { empresaId, ...operador }, select, orderBy: { id: "asc" } });
  return filas.map(dto);
}

async function exigirSucursal(empresaId: number, sucursalId: number): Promise<void> {
  if (!(await prisma.sucursal.findFirst({ where: { id: sucursalId, empresaId } }))) throw new AppError(404, "Sucursal no encontrada");
}

export async function crearOperador(empresaId: number, d: NuevoOperador) {
  await exigirSucursal(empresaId, d.sucursalId);
  await verificarEmailLibre(d.email);
  const datos = await baseInvitado(d);
  try {
    const u = await prisma.usuarioCliente.create({
      data: { ...datos, empresa: { connect: { id: empresaId } }, sucursal: { connect: { id: d.sucursalId } }, tipoUsuario: { connect: { nombre: "Cliente Operador" } } },
      select: { ...select, empresa: { select: { nombre: true, nombreComercial: true } } },
    });
    await invitarUsuario({ tabla: "cliente", id: u.id }, { correo: u.correo, organizacion: u.empresa.nombreComercial ?? u.empresa.nombre });
    return dto(u);
  } catch (e) {
    return mapearUnico(e);
  }
}

export async function cambiarOperador({ empresaId, id }: Alcance, d: CambioOperador) {
  const actual = await prisma.usuarioCliente.findFirst({ where: { id, empresaId, ...operador } });
  if (!actual) throw new AppError(404, "Usuario no encontrado");
  if (d.sucursalId !== undefined) await exigirSucursal(empresaId, d.sucursalId);
  const estado = d.activo === undefined ? undefined : d.activo ? EstadoUsuario.ACTIVO : EstadoUsuario.INACTIVO;
  return prisma.$transaction(async (tx) => {
    const u = await tx.usuarioCliente.update({ where: { id }, data: { sucursalId: d.sucursalId, estado }, select });
    // La sucursal viaja en el token: tras moverlo, debe volver a iniciar sesión.
    if (d.sucursalId !== undefined && d.sucursalId !== actual.sucursalId) await revocarSesiones({ tabla: "cliente", id }, tx);
    return dto(u);
  });
}
