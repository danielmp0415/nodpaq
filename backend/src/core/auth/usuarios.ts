import { prisma } from "../../db.js";
import type { UsuarioSesion } from "./sesion.js";

// Un usuario vive en una de tres tablas; esta referencia dice en cuál.
export type UsuarioRef = Pick<UsuarioSesion, "tabla" | "id">;

export async function datosUsuario({ tabla, id }: UsuarioRef): Promise<{ correo: string; clave: string }> {
  const args = { where: { id }, select: { correo: true, clave: true } };
  if (tabla === "cliente") return prisma.usuarioCliente.findUniqueOrThrow(args);
  if (tabla === "transportista") return prisma.usuarioTransportista.findUniqueOrThrow(args);
  return prisma.usuarioAdmin.findUniqueOrThrow(args);
}

export async function actualizarUsuario({ tabla, id }: UsuarioRef, data: { clave: string } | { dosPasos: boolean }): Promise<void> {
  const args = { where: { id }, data };
  if (tabla === "cliente") await prisma.usuarioCliente.update(args);
  else if (tabla === "transportista") await prisma.usuarioTransportista.update(args);
  else await prisma.usuarioAdmin.update(args);
}
