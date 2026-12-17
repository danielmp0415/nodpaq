import { api } from "./cliente";

export type Notificacion = { id: number; tipo: string; mensaje: string; pedidoId: number; enviadaEn: string };
export type Bandeja = { notificaciones: Notificacion[]; noLeidas: number };

/** La campana del cliente: últimas 30 de sus pedidos (AC: la empresa; CL: su sucursal). */
export const obtenerBandeja = () => api<Bandeja>("/notificaciones");
export const marcarLeidas = () => api<null>("/notificaciones/leidas", { metodo: "POST" });
