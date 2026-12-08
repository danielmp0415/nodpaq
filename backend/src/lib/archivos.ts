import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { config } from "../config.js";
import { AppError } from "../http/errores.js";

// shortcut: base64 en JSON pesa +33 %; si las fotos crecen, pasar a multipart y almacenamiento de objetos
const FORMATOS = [
  { prefijo: "data:image/jpeg;base64,", tipo: "image/jpeg", extension: ".jpg", firma: [0xff, 0xd8, 0xff] },
  { prefijo: "data:image/png;base64,", tipo: "image/png", extension: ".png", firma: [0x89, 0x50, 0x4e, 0x47] },
];
const MAX_BYTES = 10 * 1024 * 1024;

export type Imagen = { nombre: string; tipo: string; tamanoBytes: number };

/** Ruta absoluta del archivo; `basename` impide salir de la carpeta de subidas. */
export const rutaImagen = (nombre: string): string => resolve(config.uploadsDir, basename(nombre));

/** Guarda una foto JPG o PNG (data URL en base64, ≤ 10 MB) con un nombre aleatorio. */
export async function guardarImagen(dataUrl: string): Promise<Imagen> {
  const formato = FORMATOS.find((f) => dataUrl.startsWith(f.prefijo));
  const datos = formato && Buffer.from(dataUrl.slice(formato.prefijo.length), "base64");
  // La firma (bytes iniciales) evita guardar y reenviar por correo como .jpg algo que no es una imagen.
  const esImagen = formato && datos && formato.firma.every((b, i) => datos[i] === b);
  if (!formato || !esImagen || datos.length > MAX_BYTES) throw new AppError(400, "La foto debe ser JPG o PNG de hasta 10 MB");
  const nombre = randomUUID() + formato.extension;
  await mkdir(config.uploadsDir, { recursive: true });
  await writeFile(rutaImagen(nombre), datos);
  return { nombre, tipo: formato.tipo, tamanoBytes: datos.length };
}

export async function borrarImagen(nombre: string): Promise<void> {
  await rm(rutaImagen(nombre), { force: true });
}
