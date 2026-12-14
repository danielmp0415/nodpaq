import { z } from "zod";

/** PostgreSQL no guarda el carácter nulo: sin este control, un texto que lo trae acaba en un 500. */
export const sinNulo = (t: string) => !t.includes("\0");

/** Para express.json: un cuerpo con un carácter nulo en cualquier texto se rechaza con 400. */
export function rechazarNulos(_clave: string, valor: unknown): unknown {
  if (typeof valor === "string" && !sinNulo(valor)) throw new SyntaxError("Carácter nulo en el cuerpo");
  return valor;
}

/** Id numérico de un parámetro de ruta (/:id); uno inválido da -1 para que la búsqueda no encuentre nada. */
export const idParam = (v: unknown) => z.coerce.number().int().positive().catch(-1).parse(v);

/** Correo que también es el usuario de la cuenta (columnas usuario_* VarChar(50)); el login busca en minúscula. */
export const email = z.string().trim().pipe(z.email().max(50)).transform((e) => e.toLowerCase());

/** Teléfono opcional; vacío cuenta como no dado. */
export const telefono = z.string().trim().max(15).optional().transform((t) => t || undefined);

/** Texto obligatorio, sin espacios sobrantes. */
export const texto = (max: number) => z.string().trim().min(1).max(max);

/** Número tecleado con espacios o guiones (tarjeta, cuenta): se guardan solo los dígitos. */
export const digitos = (patron: RegExp, mensaje: string) =>
  z.string().transform((s) => s.replace(/[\s-]/g, "")).pipe(z.string().regex(patron, mensaje));
