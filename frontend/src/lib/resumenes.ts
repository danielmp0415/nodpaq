import type { RutaDTO } from "../api/rutas";
import type { Camion } from "../api/tipos";
import { diaLocal } from "./formato";

const porSalida = (a: RutaDTO, b: RutaDTO) => a.fechaRecogida.localeCompare(b.fechaRecogida) || a.horaSalida.localeCompare(b.horaSalida);

export function resumenTransportista(rutas: RutaDTO[], camiones: Camion[], hoy: Date) {
  const dia = diaLocal(hoy.toISOString());
  const futuras = rutas.filter((r) => r.fechaRecogida >= dia);
  const ocupados = new Set(futuras.map((r) => r.placa));
  return {
    rutas: rutas.length,
    abiertas: rutas.filter((r) => r.estadoOperativo === "EN_CONSOLIDACION").length,
    programadas: rutas.filter((r) => r.estadoOperativo === "PROGRAMADA").length,
    proximaSalida: futuras.filter((r) => r.estadoOperativo !== "COMPLETADA").sort(porSalida)[0] ?? null,
    camiones: camiones.length,
    disponibles: camiones.filter((c) => !ocupados.has(c.placa)).length,
  };
}
