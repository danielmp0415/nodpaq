import { api } from "./cliente";

export type Entrega = { codigo: string; recibidoPor: string; bultosCompletos: boolean; nota?: string; foto?: string };

export const confirmarRecogida = (pedidoId: number) => api<void>(`/pedidos/${pedidoId}/recogida`, { metodo: "POST" });

export const confirmarEntrega = (pedidoId: number, e: Entrega) => api<void>(`/pedidos/${pedidoId}/entrega`, { metodo: "POST", cuerpo: e });
