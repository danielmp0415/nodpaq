import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../../config.js";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { buscarPorEmail, COSTO_BCRYPT } from "./auth.service.js";
import { prisma } from "../../db.js";
import { buscarVigentePorHash, columna, guardarCodigo, invalidar, refDeFila } from "./codigos.js";
import { actualizarUsuario, revocarSesiones, type UsuarioRef } from "./usuarios.js";
import { EstadoUsuario } from "../estados.js";
import { cuentaDe, registrarError, registrarEvento } from "../../lib/registro.js";

const VIGENCIA_MS = 60 * 60_000;

const VIGENCIA_INVITACION_MS = 72 * 60 * 60_000;

type Enlace = { ref: UsuarioRef; correo: string; vigenciaMs: number; ahora: Date };

// Enlace de un solo uso a /restablecer; anula los anteriores del usuario.
async function enlaceClave({ ref, correo, vigenciaMs, ahora }: Enlace): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await invalidar(ref, "RECUPERAR_CLAVE", { ahora });
  await guardarCodigo({ ref, proposito: "RECUPERAR_CLAVE", valor: token, correo, vigenciaMs, ahora });
  return `${config.frontendUrl}/restablecer?token=${token}`;
}

// Un fallo de SMTP solo se registra: quien no reciba el correo puede pedir «¿Olvidaste tu contraseña?».
function enviarSinEsperar(correo: Parameters<typeof enviarCorreo>[0]): void {
  enviarCorreo(correo).catch((e: unknown) => {
    registrarError(`No se pudo enviar el correo «${correo.asunto}»`, e);
  });
}

// Responde igual exista o no el correo (no revela cuentas).
export async function recuperarClave(email: string, ahora = new Date()): Promise<void> {
  const u = await buscarPorEmail(email);
  if (!u || u.estado !== EstadoUsuario.ACTIVO) return;
  const enlace = await enlaceClave({ ref: { tabla: u.sesion.tabla, id: u.sesion.id }, correo: email, vigenciaMs: VIGENCIA_MS, ahora });
  // Sin await: el tiempo de respuesta no debe delatar si el correo existe (el envío por SMTP es lento).
  enviarSinEsperar({ para: email, asunto: "Restablece tu contraseña", texto: `Usa este enlace para elegir una contraseña nueva (vence en 1 hora):\n${enlace}` });
}

/** Correo de bienvenida a un usuario creado por su administrador, con enlace para elegir su contraseña. */
export async function invitarUsuario(ref: UsuarioRef, d: { correo: string; organizacion: string }, ahora = new Date()): Promise<void> {
  const enlace = await enlaceClave({ ref, correo: d.correo, vigenciaMs: VIGENCIA_INVITACION_MS, ahora });
  enviarSinEsperar({
    para: d.correo,
    asunto: "Te invitaron a FullRoad",
    texto: `${d.organizacion} te creó una cuenta. Elige tu contraseña con este enlace (vence en 72 horas):\n${enlace}\n\nSi vence, usa «¿Olvidaste tu contraseña?» al iniciar sesión.`,
  });
}

/** Devuelve de quién era la cuenta (para dejarlo en su actividad). */
export async function restablecerClave(d: { token: string; password: string }, ahora = new Date()): Promise<UsuarioRef> {
  const fila = await buscarVigentePorHash({ proposito: "RECUPERAR_CLAVE", valor: d.token, ahora });
  if (!fila) throw new AppError(400, "Token inválido o vencido");
  const ref = refDeFila(fila);
  const clave = await bcrypt.hash(d.password, COSTO_BCRYPT);
  // Todo o nada: consumir el token, cambiar la clave y revocar códigos 2FA, enlaces y dispositivos.
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.codigo.updateMany({ where: { id: fila.id, fechaUso: null, fechaExpiracion: { gt: ahora } }, data: { fechaUso: ahora } });
    if (count !== 1) throw new AppError(400, "Token inválido o vencido");
    await actualizarUsuario(ref, { clave }, tx);
    await revocarSesiones(ref, tx);
    await tx.codigo.updateMany({ where: { ...columna(ref), fechaUso: null }, data: { fechaUso: ahora } });
  });
  registrarEvento("clave_restablecida", { cuenta: cuentaDe(ref) });
  return ref;
}
