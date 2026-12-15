import { api } from "./cliente";

// Copiado de backend/src/ruteo/seguimiento.ts: la última ubicación conocida del camión, sin historial.
export type PosicionCamion = { lat: number; lng: number; actualizada: string };
type Coordenadas = { lat: number; lng: number };

export const enviarPosicion = (rutaId: number, c: Coordenadas) => api<void>(`/rutas/${rutaId}/posicion`, { metodo: "PUT", cuerpo: c });
export const posicionDelPedido = (pedidoId: number) => api<PosicionCamion | null>(`/pedidos/${pedidoId}/posicion`);
export const posicionDeRuta = (rutaId: number) => api<PosicionCamion | null>(`/rutas/${rutaId}/posicion`);
