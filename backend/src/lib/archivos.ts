import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { config } from "../config.js";
import { AppError } from "../http/errores.js";

// shortcut: las fotos van al disco del servidor (volumen uploads); si crecen mucho, pasar a almacenamiento de objetos
const FORMATOS = [
  { tipo: "image/jpeg", extension: ".jpg", firma: [0xff, 0xd8, 0xff] },
  { tipo: "image/png", extension: ".png", firma: [0x89, 0x50, 0x4e, 0x47] },
];
export const MAX_BYTES_FOTO = 10 * 1024 * 1024;
export const fotoInvalida = () => new AppError(400, "La foto debe ser JPG o PNG de hasta 10 MB");

export type Imagen = { nombre: string; tipo: string; tamanoBytes: number };

/** Ruta absoluta del archivo; `basename` impide salir de la carpeta de subidas. */
export const rutaImagen = (nombre: string): string => resolve(config.uploadsDir, basename(nombre));

type Limite = { maxBytes: number; error: () => AppError };
const FOTO: Limite = { maxBytes: MAX_BYTES_FOTO, error: fotoInvalida };

/** Guarda una imagen JPG o PNG (por defecto ≤ 10 MB, como una foto de entrega) con un nombre aleatorio. */
export async function guardarImagen(datos: Buffer, { maxBytes, error }: Limite = FOTO): Promise<Imagen> {
  // El formato sale de la firma (bytes iniciales), no del nombre ni del tipo que diga el cliente:
  // así no se guarda ni se reenvía por correo como .jpg algo que no es una imagen.
  const formato = FORMATOS.find((f) => f.firma.every((b, i) => datos[i] === b));
  if (!formato || datos.length > maxBytes) throw error();
  const nombre = randomUUID() + formato.extension;
  await mkdir(config.uploadsDir, { recursive: true });
  await writeFile(rutaImagen(nombre), datos);
  return { nombre, tipo: formato.tipo, tamanoBytes: datos.length };
}

export async function borrarImagen(nombre: string): Promise<void> {
  await rm(rutaImagen(nombre), { force: true });
}
