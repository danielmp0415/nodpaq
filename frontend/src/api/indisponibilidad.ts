import { api } from "./cliente";

/** RF-05.7: un camión (placa) o un conductor (conductorId) fuera de servicio; hasta null = hasta nuevo aviso. */
export type Indisponibilidad = { id: number; placa: string | null; conductorId: number | null; desde: string; hasta: string | null; motivo: string | null };
export type Para = { placa: string } | { conductorId: number };
export type NuevaIndisponibilidad = Para & { desde: string; hasta?: string; motivo?: string };

export const listarIndisponibilidades = () => api<Indisponibilidad[]>("/indisponibilidades");
export const crearIndisponibilidad = (n: NuevaIndisponibilidad) => api<Indisponibilidad>("/indisponibilidades", { metodo: "POST", cuerpo: n });
export const borrarIndisponibilidad = (id: number) => api<void>(`/indisponibilidades/${id}`, { metodo: "DELETE" });

/** Las de `para` (camión o conductor). */
export const de = (lista: Indisponibilidad[], para: Para) =>
  lista.filter((i) => ("placa" in para ? i.placa === para.placa : i.conductorId === para.conductorId));
/** ¿Alguna cubre el día `hoy` (YYYY-MM-DD)? */
export const noDisponibleHoy = (lista: Indisponibilidad[], hoy: string) => lista.some((i) => i.desde <= hoy && (i.hasta === null || i.hasta >= hoy));
