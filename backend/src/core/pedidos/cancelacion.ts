import { config } from "../../config.js";
import { aHoraLocal } from "../../lib/fechas.js";
import { round2 } from "../../ruteo/pricing.js";
import { EstadoPedido } from "../estados.js";

export const CANCELABLES: string[] = [EstadoPedido.ASIGNADO, EstadoPedido.PROGRAMADO];
export type Cargo = { porcentaje: number; monto: number };

const HORA = 3_600_000;

/** Cargo por cancelar, sobre el precio vigente, según cuánto falta para la recogida estimada.
 * Con la ruta ya iniciada se cobra 85 % aunque falten más horas: ese pedido abarató a los demás. null: no se puede. */
export function porcentajeCancelacion(c: { horasHastaRecogida: number; rutaIniciada: boolean; recogido: boolean }): number | null {
  if (c.recogido) return null;
  if (c.rutaIniciada) return 0.85;
  if (c.horasHastaRecogida > 72) return 0;
  if (c.horasHastaRecogida > 48) return 0.1;
  if (c.horasHastaRecogida > 24) return 0.2;
  if (c.horasHastaRecogida > 12) return 0.3;
  return 0.4;
}

export type Situacion = {
  estado: string; precio: number; fechaRecogida: Date; rutaIniciada: boolean;
  recogida?: { estimada: Date | null; real: Date | null };
};

/** Cargo vigente si se cancelara en `ahora`; null si el pedido ya no se puede cancelar. */
export function cargoCancelacion(s: Situacion, ahora: Date): Cargo | null {
  if (!CANCELABLES.includes(s.estado)) return null;
  const estimada = s.recogida?.estimada ?? aHoraLocal(s.fechaRecogida, config.ruteo.jornadaInicio);
  const porcentaje = porcentajeCancelacion({
    horasHastaRecogida: (estimada.getTime() - ahora.getTime()) / HORA, rutaIniciada: s.rutaIniciada, recogido: Boolean(s.recogida?.real),
  });
  return porcentaje === null ? null : { porcentaje, monto: round2(s.precio * porcentaje) };
}
