import type { Tarjeta } from "@prisma/client";
import { prisma } from "../db.js";
import { AppError } from "../http/errores.js";
import { obtenerPasarela, type DatosTarjeta } from "./pasarela.js";

export type TarjetaDTO = { id: number; marca: string; ultimos4: string; mes: number; anio: number; titular: string; predeterminada: boolean };

const dto = (t: Tarjeta): TarjetaDTO => ({
  id: t.id, marca: t.marca, ultimos4: t.ultimos4, mes: t.mesVencimiento, anio: t.anioVencimiento, titular: t.titular, predeterminada: t.predeterminada,
});

const MARCAS: [string, RegExp][] = [["VISA", /^4/], ["MASTERCARD", /^(5[1-5]|2[2-7])/], ["AMEX", /^3[47]/]];
export const marcaDe = (numero: string): string | null => MARCAS.find(([, re]) => re.test(numero))?.[0] ?? null;

/** Dígito verificador de Luhn: descarta números mal tecleados antes de ir a la pasarela. */
export function luhnValido(numero: string): boolean {
  const suma = [...numero].reverse().reduce((acc, c, i) => {
    const d = Number(c) * (i % 2 === 1 ? 2 : 1);
    return acc + (d > 9 ? d - 9 : d);
  }, 0);
  return suma % 10 === 0;
}

// La tarjeta vale hasta el último día de su mes de vencimiento.
export const vencida = (mes: number, anio: number, hoy = new Date()) =>
  anio < hoy.getFullYear() || (anio === hoy.getFullYear() && mes < hoy.getMonth() + 1);

function validar(t: DatosTarjeta): string {
  const marca = marcaDe(t.numero);
  if (!marca) throw new AppError(400, "Solo aceptamos Visa, Mastercard o American Express");
  if (!luhnValido(t.numero)) throw new AppError(400, "El número de la tarjeta no es válido");
  if (vencida(t.mes, t.anio)) throw new AppError(400, "La tarjeta está vencida");
  return marca;
}

const orden = [{ predeterminada: "desc" as const }, { id: "desc" as const }];

export const listarTarjetas = async (empresaId: number): Promise<TarjetaDTO[]> =>
  (await prisma.tarjeta.findMany({ where: { empresaId }, orderBy: orden })).map(dto);

export const tarjetaPredeterminada = (empresaId: number) => prisma.tarjeta.findFirst({ where: { empresaId, predeterminada: true } });

/** La primera tarjeta queda como predeterminada. */
export async function registrarTarjeta(empresaId: number, t: DatosTarjeta): Promise<TarjetaDTO> {
  const marca = validar(t);
  const token = await obtenerPasarela().tokenizar(t);
  const predeterminada = (await prisma.tarjeta.count({ where: { empresaId } })) === 0;
  const fila = await prisma.tarjeta.create({
    data: { empresaId, marca, ultimos4: t.numero.slice(-4), mesVencimiento: t.mes, anioVencimiento: t.anio, titular: t.titular, token, predeterminada },
  });
  return dto(fila);
}

async function propia(empresaId: number, id: number): Promise<Tarjeta> {
  const t = await prisma.tarjeta.findFirst({ where: { id, empresaId } });
  if (!t) throw new AppError(404, "Tarjeta no encontrada");
  return t;
}

export async function predeterminarTarjeta(empresaId: number, id: number): Promise<TarjetaDTO[]> {
  await propia(empresaId, id);
  await prisma.$transaction([
    prisma.tarjeta.updateMany({ where: { empresaId, predeterminada: true }, data: { predeterminada: false } }),
    prisma.tarjeta.update({ where: { id }, data: { predeterminada: true } }),
  ]);
  return listarTarjetas(empresaId);
}

/** Si se borra la predeterminada, pasa a serlo la más reciente que quede. */
export async function eliminarTarjeta(empresaId: number, id: number): Promise<TarjetaDTO[]> {
  const t = await propia(empresaId, id);
  await prisma.$transaction(async (tx) => {
    await tx.tarjeta.delete({ where: { id } });
    if (!t.predeterminada) return;
    const siguiente = await tx.tarjeta.findFirst({ where: { empresaId }, orderBy: { id: "desc" } });
    if (siguiente) await tx.tarjeta.update({ where: { id: siguiente.id }, data: { predeterminada: true } });
  });
  return listarTarjetas(empresaId);
}
