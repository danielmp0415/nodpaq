import { z } from "zod";
import { texto } from "../../http/validacion.js";

/** Datos de la persona invitada (el correo es también su usuario: columna VarChar(50)). */
export const invitado = {
  nombre: texto(100),
  email: z.email().max(50).transform((e) => e.toLowerCase()),
  telefono: z.string().trim().max(15).optional(),
};

export const idDeRuta = (v: unknown) => z.coerce.number().int().positive().catch(-1).parse(v);
