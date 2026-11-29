import { AppError } from "../../http/errores.js";

// shortcut: contador en memoria por correo (se pierde al reiniciar; con varias instancias, guardarlo en BD o Redis)
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60_000;
const fallos = new Map<string, { n: number; desde: number }>();
export const reiniciarFallosLogin = () => fallos.clear();

const vigente = (email: string) => {
  const previo = fallos.get(email);
  return previo && Date.now() - previo.desde < BLOQUEO_MS ? previo : undefined;
};

/** 429 si el correo acumula 5 claves erróneas en 15 min (frena la fuerza bruta de claves). */
export function exigirSinBloqueo(email: string): void {
  if ((vigente(email)?.n ?? 0) >= MAX_FALLOS) throw new AppError(429, "Demasiados intentos fallidos; espera 15 minutos");
}

export function anotarResultado(email: string, ok: boolean): void {
  if (ok) return void fallos.delete(email);
  const v = vigente(email);
  fallos.set(email, { n: (v?.n ?? 0) + 1, desde: v?.desde ?? Date.now() });
}
