import type { Request, RequestHandler } from "express";
import { AppError } from "./errores.js";

// shortcut: contadores en memoria (se pierden al reiniciar; con varias instancias, guardarlos en BD o Redis).
// shortcut: req.ip es la IP del cliente porque el backend no va detrás de un proxy; al poner uno (HTTPS),
// activar `app.set("trust proxy", 1)` o todos compartirán la IP del proxy.
const MAX_CLAVES = 10_000; // tope de memoria por limitador ante IPs o correos inventados
const limitadores: Map<string, Cuenta>[] = [];
export const reiniciarLimites = () => limitadores.forEach((m) => m.clear());

type Cuenta = { n: number; desde: number };
type Opciones = { max: number; ventanaMs: number; mensaje: string; clave?: (req: Request) => string };

// Libera memoria cuando se llega al tope: primero las vencidas y, si no alcanza, la más antigua.
function hacerSitio(cuentas: Map<string, Cuenta>, ahora: number, ventanaMs: number): void {
  if (cuentas.size < MAX_CLAVES) return;
  for (const [c, v] of cuentas) if (ahora - v.desde >= ventanaMs) cuentas.delete(c);
  if (cuentas.size >= MAX_CLAVES) cuentas.delete(cuentas.keys().next().value!);
}

/** Ventana fija: a partir de `max` peticiones con la misma clave (por defecto la IP) responde 429 hasta que pase `ventanaMs`. */
export function limitar({ max, ventanaMs, mensaje, clave = (req) => req.ip ?? "" }: Opciones): RequestHandler {
  const cuentas = new Map<string, Cuenta>();
  limitadores.push(cuentas);
  return (req, _res, next) => {
    const ahora = Date.now();
    const k = clave(req);
    const previa = cuentas.get(k);
    const vigente = previa && ahora - previa.desde < ventanaMs ? previa : undefined;
    if (vigente && vigente.n >= max) return next(new AppError(429, mensaje));
    if (!vigente) hacerSitio(cuentas, ahora, ventanaMs);
    cuentas.set(k, { n: (vigente?.n ?? 0) + 1, desde: vigente?.desde ?? ahora });
    next();
  };
}
