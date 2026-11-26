import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { EstadoUsuario } from "../estados.js";
import type { UsuarioSesion } from "./sesion.js";

// Un usuario vive en una de tres tablas; esta referencia dice en cuál.
export type UsuarioRef = Pick<UsuarioSesion, "tabla" | "id">;

export async function datosUsuario({ tabla, id }: UsuarioRef): Promise<{ correo: string; clave: string }> {
  const args = { where: { id }, select: { correo: true, clave: true } };
  if (tabla === "cliente") return prisma.usuarioCliente.findUniqueOrThrow(args);
  if (tabla === "transportista") return prisma.usuarioTransportista.findUniqueOrThrow(args);
  return prisma.usuarioAdmin.findUniqueOrThrow(args);
}

export type Cliente = Prisma.TransactionClient | typeof prisma;

export async function actualizarUsuario({ tabla, id }: UsuarioRef, data: { clave: string } | { dosPasos: boolean } | { nombre?: string | undefined; telefono?: string | undefined }, db: Cliente = prisma): Promise<void> {
  const args = { where: { id }, data };
  if (tabla === "cliente") await db.usuarioCliente.update(args);
  else if (tabla === "transportista") await db.usuarioTransportista.update(args);
  else await db.usuarioAdmin.update(args);
}

// Estado y versión de sesión vigentes del usuario (null si no existe): una sola consulta mínima.
export async function estadoSesion({ tabla, id }: UsuarioRef): Promise<{ estado: string; versionSesion: number } | null> {
  const args = { where: { id }, select: { estado: true, versionSesion: true } };
  if (tabla === "cliente") return prisma.usuarioCliente.findUnique(args);
  if (tabla === "transportista") return prisma.usuarioTransportista.findUnique(args);
  return prisma.usuarioAdmin.findUnique(args);
}

// Invalida todos los tokens ya emitidos del usuario; devuelve la versión de sesión nueva.
export async function revocarSesiones({ tabla, id }: UsuarioRef, db: Cliente = prisma): Promise<number> {
  const args = { where: { id }, data: { versionSesion: { increment: 1 } }, select: { versionSesion: true } };
  if (tabla === "cliente") return (await db.usuarioCliente.update(args)).versionSesion;
  if (tabla === "transportista") return (await db.usuarioTransportista.update(args)).versionSesion;
  return (await db.usuarioAdmin.update(args)).versionSesion;
}

/** Correos de los administradores de plataforma activos (avisos de incidencias). */
export async function correosAdminsPlataforma(): Promise<string[]> {
  const filas = await prisma.usuarioAdmin.findMany({ where: { estado: EstadoUsuario.ACTIVO }, select: { correo: true }, orderBy: { id: "asc" } });
  return filas.map((f) => f.correo);
}
