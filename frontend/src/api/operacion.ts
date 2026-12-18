import { api } from "./cliente";

import type { MotivoNoEntrega } from "./tipos";

export type NoEntrega = { motivo: MotivoNoEntrega; nota?: string; foto?: string; hechaEn?: string };
export type Devolucion = { recibidoPor: string; hechaEn?: string };
/** Sin bultos: una cola de una versión anterior (la recogida queda sin evidencia). */
export type Recogida = { bultos?: number; nota?: string; foto?: string; hechaEn?: string };
export type Entrega = { codigo: string; recibidoPor: string; bultosCompletos: boolean; nota?: string; foto?: string; hechaEn?: string };

// hechaEn: solo las confirmaciones hechas sin señal (cola) mandan la hora del teléfono.
/** data URL (como la guardan la pantalla y la cola sin conexión) → archivo para el formulario. */
function aArchivo(dataUrl: string): Blob {
  const [cabecera, base64 = ""] = dataUrl.split(",");
  const tipo = /^data:([^;]+)/.exec(cabecera)?.[1] ?? "application/octet-stream";
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: tipo });
}

/** Multipart: los campos como texto y la foto como archivo (no en base64 dentro del JSON). */
function conFoto(url: string, { foto, ...campos }: Record<string, string | number | boolean | undefined>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(campos)) if (v !== undefined) form.append(k, String(v));
  if (typeof foto === "string") form.append("foto", aArchivo(foto), "foto");
  return api<void>(url, { metodo: "POST", cuerpo: form });
}
export const confirmarRecogida = (pedidoId: number, r: Recogida = {}) => conFoto(`/pedidos/${pedidoId}/recogida`, r);
export const confirmarEntrega = (pedidoId: number, e: Entrega) => conFoto(`/pedidos/${pedidoId}/entrega`, e);
export const registrarNoEntrega = (pedidoId: number, n: NoEntrega) => conFoto(`/pedidos/${pedidoId}/no-entrega`, n);
export const confirmarDevolucion = (pedidoId: number, d: Devolucion) =>
  api<void>(`/pedidos/${pedidoId}/devolucion`, { metodo: "POST", cuerpo: d });

/** PROGRAMADA → EN_CURSO; repetirlo no falla. Sin iniciar, la primera recogida también inicia la ruta. */
export const iniciarRuta = (rutaId: number) => api<void>(`/rutas/${rutaId}/iniciar`, { metodo: "POST" });
