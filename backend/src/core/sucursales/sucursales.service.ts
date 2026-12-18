import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { EstadoPedido, EstadoSucursal, EstadoUsuario } from "../estados.js";

const EN_CURSO = [EstadoPedido.ASIGNADO, EstadoPedido.PROGRAMADO, EstadoPedido.EN_TRANSITO, EstadoPedido.EN_DEVOLUCION];
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** El encargado es un usuario ACTIVO de esa misma sucursal (null lo quita). */
export async function exigirEncargado(sucursalId: number, encargadoId: number | null): Promise<void> {
  if (encargadoId === null) return;
  const ok = await prisma.usuarioCliente.count({ where: { id: encargadoId, sucursalId, estado: EstadoUsuario.ACTIVO } });
  if (!ok) throw new AppError(400, "El encargado debe ser un usuario activo de esta sucursal");
}

// Qué impide desactivarla: pedidos en curso de sus usuarios y usuarios que todavía pueden entrar.
async function impedimentos(sucursalId: number): Promise<string[]> {
  const [pedidos, usuarios] = await Promise.all([
    prisma.pedido.count({ where: { estado: { in: EN_CURSO }, creadoPor: { sucursalId } } }),
    prisma.usuarioCliente.count({ where: { sucursalId, estado: { in: [EstadoUsuario.ACTIVO, EstadoUsuario.INVITADO] } } }),
  ]);
  return [
    ...(pedidos ? [plural(pedidos, "pedido en curso", "pedidos en curso")] : []),
    ...(usuarios ? [plural(usuarios, "usuario activo o invitado", "usuarios activos o invitados")] : []),
  ];
}

/** Activa o desactiva; 409 con lo que falta si no se puede. Al desactivarla se le quita el encargado. */
export async function cambiarEstadoSucursal({ empresaId, id }: { empresaId: number; id: number }, activa: boolean): Promise<void> {
  const s = await prisma.sucursal.findFirst({ where: { id, empresaId } });
  if (!s) throw new AppError(404, "Sucursal no encontrada");
  if (!activa && s.esPrincipal) throw new AppError(409, "La sucursal principal no se puede desactivar");
  const faltan = activa ? [] : await impedimentos(id);
  if (faltan.length) throw new AppError(409, `Tiene ${faltan.join(" y ")}`);
  const data = activa ? { estado: EstadoSucursal.ACTIVA } : { estado: EstadoSucursal.INACTIVA, encargadoId: null };
  await prisma.sucursal.update({ where: { id }, data });
}
