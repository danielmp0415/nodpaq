import { api } from "./cliente";
import type { Punto, Sucursal } from "./tipos";

export type DatosSucursal = Punto & { nombre: string };

export const listarSucursales = () => api<Sucursal[]>("/sucursales");

export const crearSucursal = (s: DatosSucursal) => api<Sucursal>("/sucursales", { metodo: "POST", cuerpo: s });

export const editarSucursal = (id: number, s: DatosSucursal) => api<Sucursal>(`/sucursales/${id}`, { metodo: "PATCH", cuerpo: s });

// La dirección de la sucursal como punto del mapa; sin coordenadas no hay punto.
export const puntoDe = (s: Sucursal | null): Punto | null =>
  s && s.lat !== null && s.lng !== null ? { direccion: s.direccion, provincia: s.provincia, lat: s.lat, lng: s.lng } : null;
