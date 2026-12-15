import { api } from "./cliente";

export type Entrega = { codigo: string; recibidoPor: string; bultosCompletos: boolean; nota?: string; foto?: string; hechaEn?: string };

// hechaEn: solo las confirmaciones hechas sin señal (cola) mandan la hora del teléfono.
export const confirmarRecogida = (pedidoId: number, hechaEn?: string) =>
  api<void>(`/pedidos/${pedidoId}/recogida`, { metodo: "POST", ...(hechaEn && { cuerpo: { hechaEn } }) });

/** data URL (como la guardan la pantalla y la cola sin conexión) → archivo para el formulario. */
function aArchivo(dataUrl: string): Blob {
  const [cabecera, base64 = ""] = dataUrl.split(",");
  const tipo = /^data:([^;]+)/.exec(cabecera)?.[1] ?? "application/octet-stream";
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: tipo });
}

/** Multipart: los campos como texto y la foto como archivo (no en base64 dentro del JSON). */
export function confirmarEntrega(pedidoId: number, { foto, ...campos }: Entrega) {
  const form = new FormData();
  for (const [k, v] of Object.entries(campos)) if (v !== undefined) form.append(k, String(v));
  if (foto) form.append("foto", aArchivo(foto), "foto");
  return api<void>(`/pedidos/${pedidoId}/entrega`, { metodo: "POST", cuerpo: form });
}

/** PROGRAMADA → EN_CURSO; repetirlo no falla. Sin iniciar, la primera recogida también inicia la ruta. */
export const iniciarRuta = (rutaId: number) => api<void>(`/rutas/${rutaId}/iniciar`, { metodo: "POST" });
