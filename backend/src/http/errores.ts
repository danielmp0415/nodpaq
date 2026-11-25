import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Express reconoce un manejador de errores solo si declara 4 parámetros.
// eslint-disable-next-line max-params, @typescript-eslint/no-unused-vars -- firma obligatoria de Express
export const manejadorErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof ZodError) {
    res.status(400).json({ error: "Datos inválidos", detalles: err.issues });
  } else {
    console.error(err);
    res.status(500).json({ error: "Error interno" });
  }
};
