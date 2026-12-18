import type { TipoParada } from "../api/tipos";

type Parada = { tipo: TipoParada; pedidoId?: number };

/** Posición de cada pedido entre las recogidas (se carga) y entre las entregas (sale), desde 1. */
export function ordenCarga(paradas: Parada[]): { pedidoId: number; seCarga: number; sale: number }[] {
  const ids = (tipo: Parada["tipo"]) => paradas.filter((p) => p.tipo === tipo && p.pedidoId !== undefined).map((p) => p.pedidoId as number);
  const entregas = ids("ENTREGA");
  return ids("RECOGIDA").map((pedidoId, i) => ({ pedidoId, seCarga: i + 1, sale: entregas.indexOf(pedidoId) + 1 }));
}
