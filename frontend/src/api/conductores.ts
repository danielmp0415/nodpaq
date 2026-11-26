import { api } from "./cliente";

export type Conductor = {
  id: number;
  nombre: string;
  cedula: string;
  licencia: string;
  usuario: { email: string; telefono: string | null } | null;
  rutaActual: { id: number; placa: string; fechaSalida: string; estadoOperativo: string } | null;
};

export const listarConductores = () => api<Conductor[]>("/conductores");

export const asignarConductor = (rutaId: number, conductorId: number) =>
  api<unknown>(`/rutas/${rutaId}`, { metodo: "PATCH", cuerpo: { conductorId } });
