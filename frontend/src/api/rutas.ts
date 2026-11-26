import { api } from "./cliente";

// Solo lo que usa el modal de asignar conductor; la Tarea 8 lo amplía.
export type RutaResumen = {
  id: number;
  estadoOperativo: "EN_CONSOLIDACION" | "PROGRAMADA" | "EN_CURSO" | "COMPLETADA";
  fechaRecogida: string;
  placa: string;
  conductor: { nombre: string; telefono: string | null } | null;
};

export const listarRutas = () => api<RutaResumen[]>("/rutas");
