import type { RutaDTO } from "../api/rutas";

/** La ruta EN_CURSO del conductor (aunque sea de ayer); si no hay, la PROGRAMADA más vieja de un día anterior (no salió a
 * tiempo, RF-05.6); si tampoco, la de `hoy`: la primera sin completar o, si todas lo están, la última. */
export function rutaDelConductor(rutas: RutaDTO[], hoy: string): RutaDTO | undefined {
  const enCurso = rutas.find((r) => r.estadoOperativo === "EN_CURSO");
  if (enCurso) return enCurso;
  const pendientes = rutas.filter((r) => r.estadoOperativo === "PROGRAMADA" && r.fechaRecogida < hoy);
  if (pendientes.length > 0) return pendientes.reduce((a, b) => (b.fechaRecogida < a.fechaRecogida ? b : a), pendientes[0]);
  const delDia = rutas.filter((r) => r.fechaRecogida === hoy);
  return delDia.find((r) => r.estadoOperativo !== "COMPLETADA") ?? delDia[delDia.length - 1];
}
