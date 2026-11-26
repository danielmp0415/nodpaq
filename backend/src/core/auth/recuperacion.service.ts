import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../../config.js";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { buscarPorEmail, COSTO_BCRYPT } from "./auth.service.js";
import { prisma } from "../../db.js";
import { buscarVigentePorHash, columna, guardarCodigo, invalidar, refDeFila } from "./codigos.js";
import { actualizarUsuario, revocarSesiones } from "./usuarios.js";
import { EstadoUsuario } from "../estados.js";

const VIGENCIA_MS = 60 * 60_000;

// Responde igual exista o no el correo (no revela cuentas); un fallo de SMTP solo se registra.
export async function recuperarClave(email: string, ahora = new Date()): Promise<void> {
  const u = await buscarPorEmail(email);
  if (!u || u.estado !== EstadoUsuario.ACTIVO) return;
  const ref = { tabla: u.sesion.tabla, id: u.sesion.id };
  const token = randomBytes(32).toString("hex");
  await invalidar(ref, "RECUPERAR_CLAVE", { ahora });
  await guardarCodigo({ ref, proposito: "RECUPERAR_CLAVE", valor: token, correo: email, vigenciaMs: VIGENCIA_MS, ahora });
  const enlace = `${config.frontendUrl}/restablecer?token=${token}`;
  // Sin await: el tiempo de respuesta no debe delatar si el correo existe (el envío por SMTP es lento).
  enviarCorreo({ para: email, asunto: "Restablece tu contraseña", texto: `Usa este enlace para elegir una contraseña nueva (vence en 1 hora):\n${enlace}` }).catch((e: unknown) => {
    console.error("No se pudo enviar el correo de recuperación", e);
  });
}

export async function restablecerClave(d: { token: string; password: string }, ahora = new Date()): Promise<void> {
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
}
