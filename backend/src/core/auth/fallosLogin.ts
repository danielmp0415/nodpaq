import { AppError } from "../../http/errores.js";

// shortcut: contador en memoria por correo (se pierde al reiniciar; con varias instancias, guardarlo en BD o Redis)
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60_000;
const MAX_CORREOS = 10_000; // tope de memoria ante correos inventados
const fallos = new Map<string, { n: number; desde: number }>();
export const reiniciarFallosLogin = () => fallos.clear();

const vencido = (f: { desde: number }, ahora: number) => ahora - f.desde >= BLOQUEO_MS;
const vigente = (email: string, ahora: number) => {
  const previo = fallos.get(email);
  return previo && !vencido(previo, ahora) ? previo : undefined;
};

function purgar(ahora: number): void {
  for (const [email, f] of fallos) if (vencido(f, ahora)) fallos.delete(email);
  if (fallos.size >= MAX_CORREOS) fallos.delete(fallos.keys().next().value!); // el más antiguo
}

/** Cuenta el intento antes de comprobar la clave (así los intentos en paralelo no se saltan el tope) y da 429
 * si el correo ya lleva 5 en 15 min. Un acierto lo borra con `loginCorrecto`. */
export function reservarIntento(email: string): void {
  const ahora = Date.now();
  const v = vigente(email, ahora);
  if (v && v.n >= MAX_FALLOS) throw new AppError(429, "Demasiados intentos fallidos; espera 15 minutos");
  if (!v && fallos.size >= MAX_CORREOS) purgar(ahora);
  fallos.set(email, { n: (v?.n ?? 0) + 1, desde: v?.desde ?? ahora });
}

export const loginCorrecto = (email: string) => void fallos.delete(email);
