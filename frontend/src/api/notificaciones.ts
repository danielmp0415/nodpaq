import { api } from "./cliente";

/** Cliente: pedidoId; transportista y conductor: rutaId (o ninguno, p. ej. una liquidación pagada). */
export type Notificacion = { id: number; tipo: string; mensaje: string; pedidoId: number | null; rutaId?: number | null; enviadaEn: string };
export type Bandeja = { notificaciones: Notificacion[]; noLeidas: number };

/** La campana: el cliente, las últimas 30 de sus pedidos (AC: la empresa; CL: su sucursal); el transportista y el conductor, sus avisos. */
export const obtenerBandeja = () => api<Bandeja>("/notificaciones");
export const marcarLeidas = () => api<null>("/notificaciones/leidas", { metodo: "POST" });
