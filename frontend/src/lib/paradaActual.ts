import type { TipoParada } from "../api/tipos";

/** Índice de la primera parada sin completar (la que va con "AHORA"); null si ya están todas. */
export function paradaActual(paradas: { completadaEn: string | null }[]): number | null {
  const i = paradas.findIndex((p) => !p.completadaEn);
  return i < 0 ? null : i;
}

const NOMBRES: Record<TipoParada, string> = { RECOGIDA: "Recogida", ENTREGA: "Entrega", DEVOLUCION: "Devolución" };
export const nombreTipo = (tipo: TipoParada) => NOMBRES[tipo];

type ParadaTipo = { tipo: TipoParada; pedidoId?: number };
/** Entrega que no se pudo hacer: su pedido tiene una parada de devolución (RF-07.6). */
export const entregaFallida = (p: ParadaTipo, paradas: ParadaTipo[]) =>
  p.tipo === "ENTREGA" && p.pedidoId !== undefined && paradas.some((x) => x.tipo === "DEVOLUCION" && x.pedidoId === p.pedidoId);
