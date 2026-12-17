import { api } from "./cliente";
import type { Punto, Sucursal } from "./tipos";

export type DatosSucursal = Punto & { nombre: string; encargadoId?: number | null };

export const listarSucursales = () => api<Sucursal[]>("/sucursales");

export const crearSucursal = (s: DatosSucursal) => api<Sucursal>("/sucursales", { metodo: "POST", cuerpo: s });

export const editarSucursal = (id: number, s: DatosSucursal) => api<Sucursal>(`/sucursales/${id}`, { metodo: "PATCH", cuerpo: s });

/** Desactivar: 409 con lo que falta (la principal, usuarios activos o invitados, pedidos en curso). */
export const cambiarEstadoSucursal = (id: number, activa: boolean) => api<Sucursal>(`/sucursales/${id}/estado`, { metodo: "PATCH", cuerpo: { activa } });

// La dirección de la sucursal como punto del mapa; sin coordenadas no hay punto.
export const puntoDe = (s: Sucursal | null): Punto | null =>
  s && s.lat !== null && s.lng !== null ? { direccion: s.direccion, provincia: s.provincia, lat: s.lat, lng: s.lng } : null;
