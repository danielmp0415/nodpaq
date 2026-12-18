import type { NextFunction, Response } from "express";
import { AppError } from "./errores.js";

/** Envía una foto guardada. Si la fila existe pero el archivo no, es la misma respuesta que sin foto. */
export function enviarImagen(res: Response, next: NextFunction, { ruta, tipo, sinFoto }: { ruta: string; tipo: string; sinFoto: string }): void {
  const headers = { "Content-Type": tipo, "X-Content-Type-Options": "nosniff" }; // solo si el archivo se envía
  res.sendFile(ruta, { headers }, (e?: Error & { status?: number }) => {
    if (e) next(e.status === 404 ? new AppError(404, sinFoto) : e);
  });
}
