import { api } from "./cliente";

// Copiado de backend/src/ruteo/rutas.consultas.ts (costoPorKm/costoTotal no llegan al conductor).
export type ParadaRutaDTO = {
  orden: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; lat: number; lng: number; direccion: string;
  horaEstimada: string | null; completadaEn: string | null; pesoKg: number; volumenM3: number; estadoPedido: string;
  bultos?: number; // falta en las copias sin conexión guardadas antes de que existiera
  contacto: { empresa: string; sucursal: string; telefono: string | null };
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
  /** Instante ISO. */
  horaSalida: string;
  capacidadPesoKg: number;
  capacidadVolumenM3: number;
  paradas: ParadaRutaDTO[];
};

export const listarRutas = (fecha?: string) => api<RutaDTO[]>(`/rutas${fecha ? `?fecha=${fecha}` : ""}`);
