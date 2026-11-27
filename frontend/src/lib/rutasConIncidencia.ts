import { listarIncidencias } from "../api/incidencias";
import { listarRutas, type RutaDTO } from "../api/rutas";

/** Rutas y los ids de las que tienen incidencia abierta; solo la plataforma las pide (el transportista no ve incidencias). */
export async function cargarRutas(plataforma: boolean): Promise<{ rutas: RutaDTO[]; conIncidencia: Set<number> }> {
  const [rutas, abiertas] = await Promise.all([listarRutas(), plataforma ? listarIncidencias(true) : Promise.resolve([])]);
  return { rutas, conIncidencia: new Set(abiertas.flatMap((i) => (i.rutaId === null ? [] : [i.rutaId]))) };
}
