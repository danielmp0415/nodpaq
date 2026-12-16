import { api } from "./cliente";
import type { Calificacion, PedidoDTO } from "./tipos";

/** Lo que ve el transportista; la plataforma además recibe empresa y transportista. */
export type CalificacionListada = Calificacion & {
  id: number; pedidoId: number; fecha: string; conductor: string; empresa?: string; empresaId?: number; transportista?: string; transportistaId?: number;
};

export const calificarPedido = (id: number, c: { notaConductor: number; notaServicio: number; comentario: string }) =>
  api<PedidoDTO>(`/pedidos/${id}/calificacion`, { metodo: "POST", cuerpo: c });
export const listarCalificaciones = () => api<CalificacionListada[]>("/calificaciones");

/** Plataforma: últimos 6 meses por transportista; `porMes` va alineado con `meses` ("YYYY-MM", del más viejo al actual). */
export type EvolucionCalificaciones = {
  meses: string[];
  transportistas: { id: number; nombre: string; total: number; conductor: number | null; servicio: number | null; porMes: (number | null)[] }[];
};
export const obtenerEvolucionCalificaciones = () => api<EvolucionCalificaciones>("/calificaciones/evolucion");
