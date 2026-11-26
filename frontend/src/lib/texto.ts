import type { PedidoDTO } from "../api/tipos";

/** "Villa Mella, Santo Domingo Norte" → "Villa Mella". */
export const nombreCorto = (direccion: string) => (direccion.split(",")[0] ?? "").trim();

/** "Herrera – Villa Mella" */
export const trayecto = (p: PedidoDTO) => `${nombreCorto(p.origen.direccion)} – ${nombreCorto(p.destino.direccion)}`;
