import type { NextFunction, RequestHandler, Response } from "express";
import multer from "multer";
import { MAX_BYTES_FOTO } from "../lib/archivos.js";
import { AppError } from "./errores.js";

/**
 * Lee una imagen de un formulario (multipart), en memoria y con tope. `campos`: cuántos campos de texto puede traer además.
 * En memoria, todo fallo de lectura viene del cliente (formulario mal formado o conexión cortada): es un 400, no un 500.
 */
export function recibirImagen(nombre: string, campos: number): RequestHandler {
  const leer = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES_FOTO, files: 1, fields: campos } }).single(nombre);
  return (req, res, next) => {
    leer(req, res, (e: unknown) => next(!e || e instanceof multer.MulterError ? e : new AppError(400, "Solicitud inválida")));
  };
}

/** Envía una foto guardada. Si la fila existe pero el archivo no, es la misma respuesta que sin foto. */
export function enviarImagen(res: Response, next: NextFunction, { ruta, tipo, sinFoto }: { ruta: string; tipo: string; sinFoto: string }): void {
  const headers = { "Content-Type": tipo, "X-Content-Type-Options": "nosniff" }; // solo si el archivo se envía
  res.sendFile(ruta, { headers }, (e?: Error & { status?: number }) => {
    if (e) next(e.status === 404 ? new AppError(404, sinFoto) : e);
  });
}
