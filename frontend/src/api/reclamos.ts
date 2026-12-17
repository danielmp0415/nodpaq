import { api } from "./cliente";

export type TipoReclamo = "FALTANTE" | "DANO" | "OTRO";
export type Reclamo = {
  tipo: TipoReclamo; detalle: string; estado: "ABIERTO" | "RESUELTO"; creadoEn: string; resueltoEn: string | null; notaResolucion: string | null;
};
export type ReclamoListado = Reclamo & { id: number; pedidoId: number; codigo: string; empresa: string };

export const TIPOS_RECLAMO: Record<TipoReclamo, string> = { FALTANTE: "Faltante", DANO: "Daño", OTRO: "Otro" };

export const abrirReclamo = (pedidoId: number, cuerpo: { tipo: TipoReclamo; detalle: string }) =>
  api<{ reclamo: Reclamo }>(`/pedidos/${pedidoId}/reclamo`, { metodo: "POST", cuerpo });
export const listarReclamos = () => api<ReclamoListado[]>("/reclamos");
export const resolverReclamo = (id: number, nota: string) => api<ReclamoListado>(`/reclamos/${id}`, { metodo: "PATCH", cuerpo: { nota } });
