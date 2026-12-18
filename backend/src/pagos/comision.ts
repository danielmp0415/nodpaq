import { config } from "../config.js";
import { round2 } from "../ruteo/pricing.js";

/** Única fuente del reparto: la comisión de la plataforma y el neto del transportista sobre el bruto de una ruta. */
export function repartir(bruto: number): { comision: number; neto: number } {
  const comision = round2(bruto * config.comision);
  return { comision, neto: round2(bruto - comision) };
}
