import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { borrarImagen, guardarImagen, rutaImagen } from "../../lib/archivos.js";

const MAX_BYTES_LOGO = 1024 * 1024;
const logoInvalido = () => new AppError(400, "El logo debe ser JPG o PNG de hasta 1 MB");

// Cambia el logo y borra el archivo anterior (después de guardar: si falla, la empresa conserva el que tenía).
async function reemplazar(empresaId: number, logo: string | null): Promise<void> {
  const { logo: anterior } = await prisma.empresa.findUniqueOrThrow({ where: { id: empresaId }, select: { logo: true } });
  await prisma.empresa.update({ where: { id: empresaId }, data: { logo } });
  if (anterior) await borrarImagen(anterior);
}

export async function subirLogo(empresaId: number, datos: Buffer | undefined): Promise<void> {
  if (!datos) throw logoInvalido();
  const { nombre } = await guardarImagen(datos, { maxBytes: MAX_BYTES_LOGO, error: logoInvalido });
  await reemplazar(empresaId, nombre);
}

export const quitarLogo = (empresaId: number): Promise<void> => reemplazar(empresaId, null);

/** Archivo y tipo del logo; 404 si la empresa no tiene. */
export async function logoDe(empresaId: number): Promise<{ ruta: string; tipo: string }> {
  const e = await prisma.empresa.findUnique({ where: { id: empresaId }, select: { logo: true } });
  if (!e?.logo) throw new AppError(404, "La empresa no tiene logo");
  return { ruta: rutaImagen(e.logo), tipo: e.logo.endsWith(".png") ? "image/png" : "image/jpeg" };
}
