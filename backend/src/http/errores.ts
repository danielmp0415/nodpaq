import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { registrarError } from "../lib/registro.js";

export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Status 4xx de los errores de Express/body-parser que se pueden mostrar (p. ej. 413 cuerpo muy grande, 400 JSON mal formado). */
function status4xx(err: unknown): number | null {
  if (typeof err !== "object" || err === null || !("expose" in err) || err.expose !== true) return null;
  const s = "status" in err ? err.status : "statusCode" in err ? err.statusCode : undefined;
  return typeof s === "number" && s >= 400 && s < 500 ? s : null;
}

// Express reconoce un manejador de errores solo si declara 4 parámetros.
// eslint-disable-next-line max-params, @typescript-eslint/no-unused-vars -- firma obligatoria de Express
export const manejadorErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  if ((err as { code?: unknown } | null)?.code === "ECONNABORTED") {
    res.end(); // el cliente cerró la conexión (p. ej. bajando la foto): no es un fallo del servidor
  } else if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "La foto debe ser JPG o PNG de hasta 10 MB" : "Solicitud inválida" });
  } else if (err instanceof ZodError) {
    res.status(400).json({ error: "Datos inválidos", detalles: err.issues });
  } else if (status4xx(err) !== null) {
    const status = status4xx(err)!;
    res.status(status).json({ error: status === 413 ? "La solicitud es demasiado grande" : "Solicitud inválida" });
  } else {
    registrarError("Error no controlado en una petición", err);
    res.status(500).json({ error: "Error interno" });
  }
};
