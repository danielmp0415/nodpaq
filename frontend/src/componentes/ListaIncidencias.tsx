import type { IncidenciaDTO } from "../api/incidencias";
import { codigoIncidencia, codigoRuta } from "../lib/formato";
import { Insignia, type Tono } from "./Insignia";
import estilos from "./ListaIncidencias.module.css";

export const ESTADOS: Record<IncidenciaDTO["estado"], { tono: Tono; texto: string }> = {
  ABIERTA: { tono: "peligro", texto: "ABIERTA" },
  EN_PROCESO: { tono: "secundario", texto: "EN PROCESO" },
  RESUELTA: { tono: "exito", texto: "RESUELTA" },
};

export function hace(iso: string, ahora = new Date()): string {
  const min = Math.max(0, Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  return min < 1440 ? `hace ${Math.floor(min / 60)} h` : `hace ${Math.floor(min / 1440)} d`;
}

type Props = { incidencias: IncidenciaDTO[]; seleccionada: number | null; alSeleccionar: (id: number) => void };

export function ListaIncidencias({ incidencias, seleccionada, alSeleccionar }: Props) {
  return (
    <ul className={estilos.lista}>
      {incidencias.map((i) => (
        <li key={i.id}>
          <button type="button" aria-pressed={i.id === seleccionada} className={estilos.fila} onClick={() => alSeleccionar(i.id)}>
            <span className={estilos.cabecera}>
              <span className={estilos.codigo}>{codigoIncidencia(i.id)}</span>
              <Insignia {...ESTADOS[i.estado]} />
            </span>
            <strong>{i.tipo.nombre}</strong>
            <span className={estilos.nota}>{i.rutaId === null ? "Sin ruta" : `${codigoRuta(i.rutaId)} · ${i.transportista ?? "—"}`}</span>
            <span className={estilos.nota}>{hace(i.creadaEn)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
