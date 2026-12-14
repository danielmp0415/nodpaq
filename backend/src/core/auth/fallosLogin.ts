import { AppError } from "../../http/errores.js";
import { contar, olvidar } from "../../http/limite.js";
import { registrarSeguridad } from "../../lib/registro.js";

const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60_000;
const clave = (email: string) => `login-fallido:${email}`;

/** Cuenta el intento antes de comprobar la clave (así los intentos en paralelo no se saltan el tope) y da 429
 * si el correo ya lleva 5 en 15 min. Un acierto lo borra con `loginCorrecto`. */
export async function reservarIntento(email: string): Promise<void> {
  if ((await contar(clave(email), BLOQUEO_MS)) <= MAX_FALLOS) return;
  registrarSeguridad("cuenta_bloqueada");
  throw new AppError(429, "Demasiados intentos fallidos; espera 15 minutos");
}

export const loginCorrecto = (email: string) => olvidar(clave(email));
