import { api } from "./cliente";

export type Operador = {
  id: number; nombre: string; email: string; telefono: string | null; activo: boolean;
  estado?: string; // ACTIVO, INACTIVO, BLOQUEADO o INVITADO
  sucursal: { id: number; nombre: string } | null;
};
export type NuevoOperador = { nombre: string; email: string; telefono?: string; sucursalId: number };

export const listarOperadores = () => api<Operador[]>("/operadores");

export const crearOperador = (d: NuevoOperador) => api<Operador>("/operadores", { metodo: "POST", cuerpo: d });

export const cambiarOperador = (id: number, d: { sucursalId?: number; activo?: boolean }) =>
  api<Operador>(`/operadores/${id}`, { metodo: "PATCH", cuerpo: d });

/** Manda una invitación nueva (la anterior deja de servir). */
export const reenviarInvitacion = (id: number) => api<void>(`/operadores/${id}/invitacion`, { metodo: "POST" });
