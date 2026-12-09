import { api } from "./cliente";

export type Entrega = { codigo: string; recibidoPor: string; bultosCompletos: boolean; nota?: string; foto?: string; hechaEn?: string };

// hechaEn: solo las confirmaciones hechas sin señal (cola) mandan la hora del teléfono.
export const confirmarRecogida = (pedidoId: number, hechaEn?: string) =>
  api<void>(`/pedidos/${pedidoId}/recogida`, { metodo: "POST", ...(hechaEn && { cuerpo: { hechaEn } }) });

export const confirmarEntrega = (pedidoId: number, e: Entrega) => api<void>(`/pedidos/${pedidoId}/entrega`, { metodo: "POST", cuerpo: e });
