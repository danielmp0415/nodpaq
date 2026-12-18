import type { ParadaPlan } from "../api/tipos";
import { hora } from "./formato";
import { nombreTipo } from "./paradaActual";

// Copias de tokens.css (--color-primary-600, --color-secondary-500, --color-primary-700): Google pide strings en JS.
export const COLOR_RECORRIDO = "#0d7482";
const COLOR_PROPIA = "#ffab1a";
const COLOR_AJENA = "#09535d";

export type EstiloParada = { color: string; texto: string; actual: boolean; hecha: boolean };

export function estiloParada(p: ParadaPlan, i: number, actual: number | null): EstiloParada {
  return { color: p.propia ? COLOR_PROPIA : COLOR_AJENA, texto: String(i + 1), actual: i === actual, hecha: p.completadaEn !== null };
}

/** Líneas del detalle de una parada. Las ajenas nunca muestran dirección (privacidad entre empresas). */
export function detalleParada(p: ParadaPlan, i: number): string[] {
  const lineas = [
    `Parada ${i + 1} · ${nombreTipo(p.tipo)}`,
    p.propia ? (p.direccion ?? "") : "Parada de otra empresa",
    `Hora estimada: ${p.horaEstimada ? hora(p.horaEstimada) : "—"}`,
  ];
  return p.completadaEn ? [...lineas, "Hecha"] : lineas;
}

type Punto = { lat: number; lng: number; completadaEn: string | null };
const coord = (p: Punto) => `${p.lat},${p.lng}`;

/** Enlace de Google Maps con las paradas pendientes en orden (origen: la ubicación del teléfono). */
export function urlRutaEnMaps(paradas: Punto[]): string | null {
  // shortcut: la URL de Maps admite 9 waypoints; si hay más de 10 pendientes se cubren las próximas 10
  const pendientes = paradas.filter((p) => !p.completadaEn).slice(0, 10);
  const destino = pendientes.at(-1);
  if (!destino) return null;
  const q = new URLSearchParams({ api: "1", travelmode: "driving", destination: coord(destino) });
  if (pendientes.length > 1) q.set("waypoints", pendientes.slice(0, -1).map(coord).join("|"));
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}
