import type { PedidoDTO } from "../api/tipos";
import { fechaCorta, hora } from "./formato";

type Hitos = Pick<PedidoDTO, "estado" | "creadoEn" | "recogidoEn" | "horaRecogidaEstimada"> & { entregadoEn: string | null };

const cuando = (iso: string) => `${fechaCorta(iso)} ${hora(iso)}`;

/** Paso de la línea temporal donde va el pedido (ENTREGADO: el último ya está hecho; CANCELADO: ninguno). */
export const PASO_ACTUAL: Record<PedidoDTO["estado"], number> = { ASIGNADO: 0, PROGRAMADO: 0, EN_TRANSITO: 1, ENTREGADO: 3, EN_DEVOLUCION: 1, DEVUELTO: -1, CANCELADO: -1 };

/** Pasos de la línea temporal: en un pedido cancelado no se promete la hora prevista. */
export function pasosPedido(p: Hitos) {
  const prevista = p.estado !== "CANCELADO" && p.horaRecogidaEstimada && `previsto ${cuando(p.horaRecogidaEstimada)}`;
  return [
    { texto: "Asignado a ruta", detalle: cuando(p.creadoEn) },
    { texto: "En tránsito", detalle: p.recogidoEn ? cuando(p.recogidoEn) : prevista },
    { texto: "Entregado", detalle: p.entregadoEn && cuando(p.entregadoEn) },
  ];
}
