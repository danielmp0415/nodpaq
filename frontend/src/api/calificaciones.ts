import { api } from "./cliente";
import type { Calificacion, PedidoDTO } from "./tipos";

/** Lo que ve el transportista; la plataforma además recibe empresa y transportista. */
export type CalificacionListada = Calificacion & {
  id: number; pedidoId: number; fecha: string; conductor: string; empresa?: string; transportista?: string;
};

export const calificarPedido = (id: number, c: { notaConductor: number; notaServicio: number; comentario: string }) =>
  api<PedidoDTO>(`/pedidos/${id}/calificacion`, { metodo: "POST", cuerpo: c });
export const listarCalificaciones = () => api<CalificacionListada[]>("/calificaciones");
