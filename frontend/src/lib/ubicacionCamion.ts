import type { PosicionCamion } from "../api/seguimiento";

/** A partir de 2 min sin datos se avisa que la ubicación puede haber cambiado (pantalla bloqueada, otra app, sin señal). */
export const VIEJA_MS = 2 * 60_000;

const lapso = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`);

/** «Camión: última ubicación hace 8 s». Es la última conocida, no un rastreo continuo: siempre dice su hora. */
export function textoUbicacion(p: PosicionCamion | null, ahora = Date.now()): string {
  if (!p) return "Ubicación del camión: aún no disponible";
  const ms = Math.max(0, ahora - Date.parse(p.actualizada));
  const vieja = ms > VIEJA_MS ? " · puede haber cambiado" : "";
  return `Camión: última ubicación hace ${lapso(Math.round(ms / 1000))}${vieja}`;
}
