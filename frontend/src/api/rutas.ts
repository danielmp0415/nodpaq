import { api } from "./cliente";
import type { TipoParada } from "./tipos";

// Copiado de backend/src/ruteo/rutas.consultas.ts (costoPorKm/costoTotal/netoEstimado no llegan al conductor).
export type ParadaRutaDTO = {
  orden: number; tipo: TipoParada; pedidoId: number; lat: number; lng: number; direccion: string;
  horaEstimada: string | null; completadaEn: string | null; pesoKg: number; volumenM3: number; estadoPedido: string;
  bultos?: number; // falta en las copias sin conexión guardadas antes de que existiera
  // En la recogida, la sucursal y quien creó el pedido; en la entrega, quien recibe (sucursal null).
  contacto: { empresa: string; sucursal: string | null; nombre?: string; telefono: string | null }; // nombre falta en copias viejas
  empresaId?: number; // falta en las copias sin conexión viejas
  recibidoPor: string | null; // solo en entregas hechas
  porEnviar?: boolean; // solo en la copia local: confirmada sin señal, falta enviarla
};

export type RutaDTO = {
  id: number;
  estado: string;
  estadoOperativo: "EN_CONSOLIDACION" | "PROGRAMADA" | "EN_CURSO" | "COMPLETADA";
  progreso: { hechas: number; total: number };
  /** "YYYY-MM-DD" (día local). */
  fechaRecogida: string;
  placa: string;
  conductor: { nombre: string; telefono: string | null } | null;
  transportista?: { id: number; nombre: string }; // falta en las copias sin conexión viejas
  distanciaTotalKm: number;
  costoPorKm?: number;
  costoTotal?: number;
  /** Neto para el transportista si la ruta se completa así; null si ya está completada (ver la liquidación). No llega al conductor. */
  netoEstimado?: number | null;
  /** PROGRAMADA que no salió 60 min después de su hora (RF-05.6). Falta en las copias sin conexión viejas. */
  atrasada?: boolean;
  /** El transportista avisó que no puede hacerla y la plataforma aún no la atiende (RF-05.8). */
  rechazoPendiente?: boolean;
  /** Instante ISO. */
  horaSalida: string;
  capacidadPesoKg: number;
  capacidadVolumenM3: number;
  paradas: ParadaRutaDTO[];
};

export const rechazarRuta = (rutaId: number, motivo: string) => api<void>(`/rutas/${rutaId}/rechazo`, { metodo: "POST", cuerpo: { motivo } });
export const listarRutas = (fecha?: string) => api<RutaDTO[]>(`/rutas${fecha ? `?fecha=${fecha}` : ""}`);
