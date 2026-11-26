import { api } from "./cliente";

// Copiado de backend/src/ruteo/incidencias.service.ts.
export type IncidenciaDTO = {
  id: number;
  tipo: { id: number; nombre: string };
  pedidoId: number;
  rutaId: number | null;
  placa: string | null;
  transportista: string | null;
  conductor: { nombre: string; email: string } | null;
  paradasPendientes: number;
  clientesAfectados: number;
  detalle: string;
  requiereReasignacion: boolean;
  estado: "ABIERTA" | "EN_PROCESO" | "RESUELTA";
  creadaEn: string;
  resueltaEn: string | null;
  notaResolucion: string | null;
};

export type NuevaIncidencia = { pedidoId: number; tipoId: number; detalle: string; requiereReasignacion: boolean; lat?: number; lng?: number };

export const listarIncidencias = (abiertas?: boolean) =>
  api<IncidenciaDTO[]>(`/incidencias${abiertas === undefined ? "" : `?abiertas=${abiertas}`}`);

export const reportarIncidencia = (i: NuevaIncidencia) => api<IncidenciaDTO>("/incidencias", { metodo: "POST", cuerpo: i });

export const resolverIncidencia = (id: number, nota?: string) =>
  api<IncidenciaDTO>(`/incidencias/${id}`, { metodo: "PATCH", cuerpo: { resuelta: true, ...(nota && { nota }) } });

export const listarTiposIncidencia = () => api<{ id: number; nombre: string }[]>("/tipos-incidencia");
