import { EstadoRuta } from "../core/estados.js";

export type EstadoOperativo = "EN_CONSOLIDACION" | Exclude<EstadoRuta, "ABIERTA">;
export type Progreso = { estadoOperativo: EstadoOperativo; progreso: { hechas: number; total: number } };

/** Estado guardado de la ruta (ABIERTA se muestra como EN_CONSOLIDACION) y paradas hechas de las totales. */
export function estadoOperativo(estado: EstadoRuta, paradas: { completadaEn: string | null }[]): Progreso {
  return {
    estadoOperativo: estado === EstadoRuta.ABIERTA ? "EN_CONSOLIDACION" : estado,
    progreso: { hechas: paradas.filter((p) => p.completadaEn !== null).length, total: paradas.length },
  };
}
