import { z } from "zod";
import { config } from "../config.js";

// Fechas de recogida: "YYYY-MM-DD" en la API, medianoche UTC en BD (@db.Date). Nunca `new Date("YYYY-MM-DD")` suelto.

export function parsearFecha(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export const formatearFecha = (fecha: Date): string => fecha.toISOString().slice(0, 10);

/** La hora local `hora` del día calendario de una fecha @db.Date. */
export const aHoraLocal = (fecha: Date, hora: number): Date =>
  new Date(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), hora);

/** Hasta este momento (HORA_CORTE del día anterior) se aceptan pedidos para `fecha`. */
export function corteDe(fecha: Date): Date {
  const corte = aHoraLocal(fecha, config.ruteo.horaCorte);
  corte.setDate(corte.getDate() - 1);
  return corte;
}

/** Límites del día calendario de `fecha` en la zona horaria del proceso (America/Santo_Domingo). */
export function diaLocal(fecha: Date): { gte: Date; lt: Date } {
  const gte = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  return { gte, lt: new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + 1) };
}

/** Primer día del mes local de `ahora`, a medianoche local. */
export const inicioDeMes = (ahora: Date): Date => new Date(ahora.getFullYear(), ahora.getMonth(), 1);

/** "YYYY-MM-DD" del día calendario local de un instante (p. ej. `fechaSalida` de una ruta). */
export const fechaLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// YYYY-MM-DD y fecha real (2027-02-30 no). Un solo refine: zod sigue validando tras fallar un regex.
export const esquemaFecha = z.string().refine((s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && formatearFecha(parsearFecha(s)) === s, "Fecha inválida");
