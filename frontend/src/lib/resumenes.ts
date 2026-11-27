import type { RutaDTO } from "../api/rutas";
import type { Camion } from "../api/tipos";
import { diaLocal } from "./formato";

const porSalida = (a: RutaDTO, b: RutaDTO) => a.fechaRecogida.localeCompare(b.fechaRecogida) || a.horaSalida.localeCompare(b.horaSalida);
const porSalir = (r: RutaDTO) => r.estadoOperativo === "PROGRAMADA" || r.estadoOperativo === "EN_CONSOLIDACION";

/** Fracción ocupada del camión: la mayor entre peso y volumen de lo que recoge (como `ocupacionMedia` del backend). */
export function ocupacion(r: RutaDTO): number {
  const recogidas = r.paradas.filter((p) => p.tipo === "RECOGIDA");
  const fraccion = (usado: number, capacidad: number) => (capacidad > 0 ? usado / capacidad : 0);
  return Math.max(
    fraccion(recogidas.reduce((s, p) => s + p.pesoKg, 0), r.capacidadPesoKg),
    fraccion(recogidas.reduce((s, p) => s + p.volumenM3, 0), r.capacidadVolumenM3),
  );
}

export function resumenTransportista(rutas: RutaDTO[], camiones: Camion[], hoy: Date) {
  const dia = diaLocal(hoy.toISOString());
  const futuras = rutas.filter((r) => r.fechaRecogida >= dia);
  const ocupados = new Set(futuras.map((r) => r.placa));
  return {
    rutas: rutas.length,
    abiertas: rutas.filter((r) => r.estadoOperativo === "EN_CONSOLIDACION").length,
    programadas: rutas.filter((r) => r.estadoOperativo === "PROGRAMADA").length,
    enCurso: rutas.filter((r) => r.estadoOperativo === "EN_CURSO").length,
    proximaSalida: futuras.filter(porSalir).sort(porSalida)[0] ?? null,
    camiones: camiones.length,
    disponibles: camiones.filter((c) => !ocupados.has(c.placa)).length,
  };
}
