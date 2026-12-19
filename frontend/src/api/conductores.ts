import { api } from "./cliente";
import type { EstadoDocumento } from "./tipos";

export type Conductor = {
  id: number;
  nombre: string;
  cedula: string;
  licencia: string;
  vencimientoLicencia: string | null;
  estadoLicencia: EstadoDocumento;
  usuario: { email: string; telefono: string | null; activo: boolean; estado?: string } | null; // null: alta antigua sin usuario
  rutaActual: { id: number; placa: string; fechaSalida: string; estadoOperativo: string } | null;
  calificacion: { conductor: number | null; servicio: number | null; total: number } | null; // null: sin calificaciones
};

export const listarConductores = () => api<Conductor[]>("/conductores");

export const asignarConductor = (rutaId: number, conductorId: number) =>
  api<unknown>(`/rutas/${rutaId}`, { metodo: "PATCH", cuerpo: { conductorId } });

export type NuevoConductor = { nombre: string; email: string; telefono?: string; cedula: string; licencia: string; vencimientoLicencia: string };

export const crearConductor = (d: NuevoConductor) => api<{ id: number }>("/conductores", { metodo: "POST", cuerpo: d });

export const activarConductor = (id: number, activo: boolean) =>
  api<unknown>(`/conductores/${id}`, { metodo: "PATCH", cuerpo: { activo } });

export const guardarVencimientoLicencia = (id: number, vencimientoLicencia: string) =>
  api<void>(`/conductores/${id}`, { metodo: "PATCH", cuerpo: { vencimientoLicencia } });

/** Manda una invitación nueva al usuario del conductor (la anterior deja de servir). */
export const reinvitarConductor = (id: number) => api<void>(`/conductores/${id}/invitacion`, { metodo: "POST" });
