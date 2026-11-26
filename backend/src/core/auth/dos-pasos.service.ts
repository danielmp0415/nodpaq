import { randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { prisma } from "../../db.js";
import { buscarVigente, buscarVigentePorHash, columna, consumir, guardarCodigo, iguales, invalidar, sha256 } from "./codigos.js";
import { actualizarUsuario, datosUsuario, type Cliente, type UsuarioRef } from "./usuarios.js";

const MAX_INTENTOS = 5;
const MAX_CODIGOS_POR_VENTANA = 3; // cada código nuevo da 5 intentos nuevos: se limita cuántos se emiten
const MIN = 60_000;
const VIGENCIA_CODIGO_MS = 10 * MIN;
const VIGENCIA_DISPOSITIVO_MS = 30 * 24 * 60 * MIN;

// Cuenta + invalida + crea bajo un candado por usuario: peticiones en paralelo no saltan el tope ni dejan varios códigos activos.
type Emision = { ref: UsuarioRef; codigo: string; correo: string; ahora: Date };

async function emitirCodigo({ ref, codigo, correo, ahora }: Emision): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ref.tabla}::text), ${ref.id}::int)`;
    const desde = new Date(ahora.getTime() - VIGENCIA_CODIGO_MS);
    const recientes = await tx.codigo.count({ where: { ...columna(ref), proposito: "LOGIN_2FA", creadoEn: { gte: desde } } });
    if (recientes >= MAX_CODIGOS_POR_VENTANA) throw new AppError(429, "Espera unos minutos antes de pedir otro código");
    await tx.codigo.updateMany({ where: { ...columna(ref), proposito: "LOGIN_2FA", fechaUso: null }, data: { fechaUso: ahora } });
    const fila = await tx.codigo.create({
      data: { ...columna(ref), proposito: "LOGIN_2FA", codigoHash: sha256(codigo), correoDestino: correo, fechaExpiracion: new Date(ahora.getTime() + VIGENCIA_CODIGO_MS) },
    });
    return fila.id;
  });
}

export async function enviarCodigo(ref: UsuarioRef, ahora = new Date()): Promise<void> {
  const { correo } = await datosUsuario(ref);
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const filaId = await emitirCodigo({ ref, codigo, correo, ahora });
  try {
    await enviarCorreo({ para: correo, asunto: "Tu código de verificación", texto: `Tu código de verificación: ${codigo}\nVence en 10 minutos.` });
  } catch (e) {
    console.error("No se pudo enviar el código de verificación", e);
    await consumir(filaId, ahora); // que no quede un código usable que el usuario nunca recibió
    throw new AppError(502, "No pudimos enviar el código, intenta de nuevo");
  }
}

export async function verificarCodigo(ref: UsuarioRef, codigo: string, ahora = new Date()): Promise<boolean> {
  const fila = await buscarVigente(ref, "LOGIN_2FA", ahora);
  if (!fila) return false;
  // El intento se reserva antes de comparar: así las peticiones en paralelo no se saltan el límite.
  const { count } = await prisma.codigo.updateMany({
    where: { id: fila.id, fechaUso: null, intentos: { lt: MAX_INTENTOS } },
    data: { intentos: { increment: 1 } },
  });
  if (count === 0) return false;
  if (iguales(sha256(codigo), fila.codigoHash)) return consumir(fila.id, ahora);
  const actual = await prisma.codigo.findUnique({ where: { id: fila.id }, select: { intentos: true } });
  if ((actual?.intentos ?? MAX_INTENTOS) >= MAX_INTENTOS) await consumir(fila.id, ahora);
  return false;
}

export async function recordarDispositivo(ref: UsuarioRef, ahora = new Date()): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const { correo } = await datosUsuario(ref);
  await guardarCodigo({ ref, proposito: "DISPOSITIVO", valor: token, correo, vigenciaMs: VIGENCIA_DISPOSITIVO_MS, ahora });
  return token;
}

export async function dispositivoValido(ref: UsuarioRef, token: string, ahora = new Date()): Promise<boolean> {
  return (await buscarVigentePorHash({ proposito: "DISPOSITIVO", valor: token, ahora, ref })) !== null;
}

export const olvidarDispositivos = (ref: UsuarioRef, db?: Cliente): Promise<void> => invalidar(ref, "DISPOSITIVO", db ? { db } : {});

export async function cambiarDosPasos(ref: UsuarioRef, d: { activo: boolean; password: string }): Promise<void> {
  const { clave } = await datosUsuario(ref);
  if (!(await bcrypt.compare(d.password, clave))) throw new AppError(401, "Contraseña incorrecta");
  await actualizarUsuario(ref, { dosPasos: d.activo });
  if (!d.activo) await olvidarDispositivos(ref);
}
