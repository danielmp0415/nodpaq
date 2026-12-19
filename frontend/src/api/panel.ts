import { api } from "./cliente";
import type { RutaDTO } from "./rutas";
import type { FilaPuntualidad, PanelEmpresaDTO, Puntualidad } from "./tipos";

export const obtenerPanelEmpresa = (mes: string) => api<PanelEmpresaDTO>(`/panel/empresa?mes=${mes}`);

/** Seguros o licencias por atender (RF-05.9). */
export type ResumenDocumentos = { vencidos: number; porVencer: number; sinFecha: number };
// Copiado de backend/src/core/panel/panel.transportista.ts.
export type PanelTransportistaDTO = {
  /** Sin completar. */
  rutas: number; programadas: number; enCurso: number; rutasAtrasadas: number;
  proximaSalida: RutaDTO | null; rutasActivas: RutaDTO[];
  /** Disponible: sin ruta de hoy en adelante y en servicio hoy. */
  camiones: number; disponibles: number;
  /** Neto de las rutas que salieron en el mes elegido. */
  netoMes: number;
  /** Liquidaciones pendientes de pago. */
  porCobrar: number;
  /** De las rutas activas. */
  netoEstimado: number;
  transferenciasFallidas: number; montoFallido: number;
  reclamosPorResponder: number; conductoresInvitados: number;
  /** No disponibles hoy (RF-05.7). */
  camionesFuera: number; conductoresFuera: number;
  sinCuentaBancaria: boolean;
  seguros: ResumenDocumentos; licencias: ResumenDocumentos;
  /** Nota media de sus conductores (1 a 5); null sin calificaciones. */
  calificacion: number | null; calificaciones: number;
  /** Fracción 0–1 de las rutas que ya salieron, con salida en el mes elegido. */
  ocupacionMes: number;
  puntualidad: Puntualidad; puntualidadPorConductor: FilaPuntualidad[];
  serie: { mes: string; rutas: number; neto: number; ocupacion: number }[];
};

export const obtenerPanelTransportista = (mes: string) => api<PanelTransportistaDTO>(`/panel/transportista?mes=${mes}`);
