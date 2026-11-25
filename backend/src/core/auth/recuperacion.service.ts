import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../../config.js";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { buscarPorEmail, COSTO_BCRYPT } from "./auth.service.js";
import { buscarVigentePorHash, consumir, guardarCodigo, invalidar, refDeFila } from "./codigos.js";
import { olvidarDispositivos } from "./dos-pasos.service.js";
import { actualizarUsuario } from "./usuarios.js";

const VIGENCIA_MS = 60 * 60_000;

// Responde igual exista o no el correo (no revela cuentas); un fallo de SMTP solo se registra.
export async function recuperarClave(email: string, ahora = new Date()): Promise<void> {
  const u = await buscarPorEmail(email);
  if (!u || u.estado === "INACTIVO") return;
  const ref = { tabla: u.sesion.tabla, id: u.sesion.id };
  const token = randomBytes(32).toString("hex");
  await invalidar(ref, "RECUPERAR_CLAVE", ahora);
  await guardarCodigo({ ref, proposito: "RECUPERAR_CLAVE", valor: token, correo: email, vigenciaMs: VIGENCIA_MS, ahora });
  const enlace = `${config.frontendUrl}/restablecer?token=${token}`;
  try {
    await enviarCorreo({ para: email, asunto: "Restablece tu contraseña", texto: `Usa este enlace para elegir una contraseña nueva (vence en 1 hora):\n${enlace}` });
  } catch (e) {
    console.error("No se pudo enviar el correo de recuperación", e);
  }
}

export async function restablecerClave(d: { token: string; password: string }, ahora = new Date()): Promise<void> {
  const fila = await buscarVigentePorHash({ proposito: "RECUPERAR_CLAVE", valor: d.token, ahora });
  if (!fila || !(await consumir(fila.id, ahora))) throw new AppError(400, "Token inválido o vencido");
  const ref = refDeFila(fila);
  await actualizarUsuario(ref, { clave: await bcrypt.hash(d.password, COSTO_BCRYPT) });
  await invalidar(ref, "RECUPERAR_CLAVE", ahora);
  await olvidarDispositivos(ref);
}
