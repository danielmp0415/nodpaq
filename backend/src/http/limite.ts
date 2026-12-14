import type { Request, RequestHandler } from "express";
import { prisma } from "../db.js";
import { registrarSeguridad } from "../lib/registro.js";
import { AppError } from "./errores.js";

// Contadores en la base de datos: sobreviven a reinicios y despliegues, y valen con varias instancias.
// req.ip es la IP del cliente también detrás de los proxies de producción ("trust proxy" en app.ts).
const MAX_CLAVE = 200; // largo de clave_limite

/** Suma una petición a `clave` en su ventana fija y devuelve cuántas lleva. Atómico: en paralelo no se salta el tope. */
export async function contar(clave: string, ventanaMs: number, ahora = new Date()): Promise<number> {
  const vencida = new Date(ahora.getTime() - ventanaMs);
  const [fila] = await prisma.$queryRaw<{ cuenta: number }[]>`
    INSERT INTO limite_peticion AS l (clave_limite, cuenta_limite, desde_limite)
    VALUES (${clave.slice(0, MAX_CLAVE)}, 1, ${ahora})
    ON CONFLICT (clave_limite) DO UPDATE SET
      cuenta_limite = CASE WHEN l.desde_limite <= ${vencida} THEN 1 ELSE l.cuenta_limite + 1 END,
      desde_limite  = CASE WHEN l.desde_limite <= ${vencida} THEN ${ahora} ELSE l.desde_limite END
    RETURNING cuenta_limite AS cuenta`;
  return fila.cuenta;
}

export const olvidar = async (clave: string) => void (await prisma.$executeRaw`DELETE FROM limite_peticion WHERE clave_limite = ${clave.slice(0, MAX_CLAVE)}`);

/** Job: borra los contadores viejos (la ventana más larga es de 1 h; se deja un día de margen). */
export const limpiarLimites = async (ahora: Date) =>
  void (await prisma.$executeRaw`DELETE FROM limite_peticion WHERE desde_limite < ${new Date(ahora.getTime() - 24 * 60 * 60_000)}`);

type Opciones = { nombre: string; max: number; ventanaMs: number; mensaje: string; clave?: (req: Request) => string };

/** Ventana fija: a partir de `max` peticiones con la misma clave (por defecto la IP) responde 429 hasta que pase `ventanaMs`. */
export function limitar({ nombre, max, ventanaMs, mensaje, clave = (req) => req.ip ?? "" }: Opciones): RequestHandler {
  return async (req, _res, next) => {
    if ((await contar(`${nombre}:${clave(req)}`, ventanaMs)) > max) {
      registrarSeguridad("limite_superado", { limite: nombre });
      throw new AppError(429, mensaje);
    }
    next();
  };
}
