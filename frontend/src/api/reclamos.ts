import { api } from "./cliente";

export type TipoReclamo = "FALTANTE" | "DANO" | "OTRO";
export type Reclamo = {
  tipo: TipoReclamo; detalle: string; estado: "ABIERTO" | "RESUELTO"; creadoEn: string; resueltoEn: string | null; notaResolucion: string | null;
};
/** RF-02.11: lo que ven la plataforma y el transportista; el cliente no recibe la respuesta. */
export type EvidenciaRecogida = { bultos: number; nota: string | null; tieneFoto: boolean };
export type EvidenciaEntrega = { bultosCompletos: boolean; nota: string | null; tieneFoto: boolean };
export type ReclamoListado = Reclamo & {
  id: number; pedidoId: number; codigo: string; empresa: string;
  respuesta?: { texto: string; en: string } | null; recogida?: EvidenciaRecogida | null; entrega?: EvidenciaEntrega | null;
};

export const TIPOS_RECLAMO: Record<TipoReclamo, string> = { FALTANTE: "Faltante", DANO: "Daño", OTRO: "Otro" };

export const abrirReclamo = (pedidoId: number, cuerpo: { tipo: TipoReclamo; detalle: string }) =>
  api<{ reclamo: Reclamo }>(`/pedidos/${pedidoId}/reclamo`, { metodo: "POST", cuerpo });
export const listarReclamos = () => api<ReclamoListado[]>("/reclamos");
export const resolverReclamo = (id: number, nota: string) => api<ReclamoListado>(`/reclamos/${id}`, { metodo: "PATCH", cuerpo: { nota } });
export const responderReclamo = (id: number, texto: string) => api<void>(`/reclamos/${id}/respuesta`, { metodo: "PATCH", cuerpo: { texto } });
export const obtenerFotoReclamo = (id: number, momento: "recogida" | "entrega") => api<Blob>(`/reclamos/${id}/foto/${momento}`, { blob: true });
