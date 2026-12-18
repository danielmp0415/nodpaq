import { z } from "zod";

// Meses como clave "AAAA-MM" en hora local (zona del proceso), igual que inicioDeMes en fechas.ts.

export const claveMes = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** AAAA-MM, mes 01-12 y no posterior al mes actual (se evalúa al validar). */
export const esquemaMes = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes inválido")
  .refine((s) => s <= claveMes(new Date()), "El mes no puede ser futuro");

export function rangoDeMes(mes: string): { gte: Date; lt: Date } {
  const [y, m] = mes.split("-").map(Number);
  return { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) };
}

/** Del inicio del primer mes al final del último (`meses` en orden). */
export const rangoDeMeses = (meses: string[]) => ({ gte: rangoDeMes(meses[0]).gte, lt: rangoDeMes(meses[meses.length - 1]).lt });

/** 12 claves, la más vieja primero; la última es el mes de `ahora`. */
export const ultimos12 = (ahora: Date): string[] =>
  Array.from({ length: 12 }, (_, i) => claveMes(new Date(ahora.getFullYear(), ahora.getMonth() - 11 + i, 1)));

/** Suma `valor` por mes, alineado a `meses`; 0 si no hay filas. Ignora filas fuera de `meses`. */
export function porMes<T>(filas: T[], campos: { fecha: (f: T) => Date; valor: (f: T) => number }, meses: string[]): number[] {
  const suma = new Map(meses.map((m) => [m, 0]));
  for (const f of filas) {
    const k = claveMes(campos.fecha(f));
    if (suma.has(k)) suma.set(k, suma.get(k)! + campos.valor(f));
  }
  return meses.map((m) => suma.get(m)!);
}
