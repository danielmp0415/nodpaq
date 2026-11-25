import { createHash, timingSafeEqual } from "node:crypto";
import type { Codigo } from "@prisma/client";
import { prisma } from "../../db.js";
import type { UsuarioRef } from "./usuarios.js";

export type Proposito = "LOGIN_2FA" | "RECUPERAR_CLAVE" | "DISPOSITIVO";

export const sha256 = (valor: string): string => createHash("sha256").update(valor).digest("hex");
// Ambos lados son digests sha256 (misma longitud), así que timingSafeEqual no lanza.
export const iguales = (a: string, b: string): boolean => timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Exactamente una columna de usuario por fila (CHECK ck_codigo_un_solo_usuario).
export function columna({ tabla, id }: UsuarioRef) {
  if (tabla === "cliente") return { usuarioClienteId: id };
  if (tabla === "transportista") return { usuarioTransportistaId: id };
  return { adminId: id };
}

export function refDeFila(f: Codigo): UsuarioRef {
  if (f.usuarioClienteId !== null) return { tabla: "cliente", id: f.usuarioClienteId };
  if (f.usuarioTransportistaId !== null) return { tabla: "transportista", id: f.usuarioTransportistaId };
  return { tabla: "admin", id: f.adminId! };
}

type NuevoCodigo = { ref: UsuarioRef; proposito: Proposito; valor: string; correo: string; vigenciaMs: number; ahora: Date };

export async function guardarCodigo({ ref, proposito, valor, correo, vigenciaMs, ahora }: NuevoCodigo): Promise<Codigo> {
  return prisma.codigo.create({
    data: { ...columna(ref), proposito, codigoHash: sha256(valor), correoDestino: correo, fechaExpiracion: new Date(ahora.getTime() + vigenciaMs) },
  });
}

// "Revocar" = marcar como usado; las filas quedan como historial.
export async function invalidar(ref: UsuarioRef, proposito: Proposito, ahora = new Date()): Promise<void> {
  await prisma.codigo.updateMany({ where: { ...columna(ref), proposito, fechaUso: null }, data: { fechaUso: ahora } });
}

// Consume una fila vigente una sola vez; false si ya se usó (también ante dos peticiones simultáneas).
export async function consumir(id: number, ahora: Date): Promise<boolean> {
  const { count } = await prisma.codigo.updateMany({ where: { id, fechaUso: null, fechaExpiracion: { gt: ahora } }, data: { fechaUso: ahora } });
  return count === 1;
}

type Busqueda = { proposito: Proposito; valor: string; ahora: Date; ref?: UsuarioRef };

export function buscarVigentePorHash({ proposito, valor, ahora, ref }: Busqueda): Promise<Codigo | null> {
  return prisma.codigo.findFirst({
    where: { ...(ref ? columna(ref) : {}), proposito, codigoHash: sha256(valor), fechaUso: null, fechaExpiracion: { gt: ahora } },
  });
}

export function contarRecientes(ref: UsuarioRef, proposito: Proposito, desde: Date): Promise<number> {
  return prisma.codigo.count({ where: { ...columna(ref), proposito, creadoEn: { gte: desde } } });
}

export function buscarVigente(ref: UsuarioRef, proposito: Proposito, ahora: Date): Promise<Codigo | null> {
  return prisma.codigo.findFirst({
    where: { ...columna(ref), proposito, fechaUso: null, fechaExpiracion: { gt: ahora } },
    orderBy: { id: "desc" },
  });
}
