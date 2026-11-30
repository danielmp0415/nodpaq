import { z } from "zod";

/** Texto obligatorio, sin espacios sobrantes. */
export const texto = (max: number) => z.string().trim().min(1).max(max);

/** Número tecleado con espacios o guiones (tarjeta, cuenta): se guardan solo los dígitos. */
export const digitos = (patron: RegExp, mensaje: string) =>
  z.string().transform((s) => s.replace(/[\s-]/g, "")).pipe(z.string().regex(patron, mensaje));
