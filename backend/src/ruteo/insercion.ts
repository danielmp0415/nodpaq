export type Parada = { pedidoId: number; tipo: "RECOGIDA" | "ENTREGA" };
export type FnDistancia = (a: Parada, b: Parada) => number;

/** Cada RECOGIDA apila su pedido; cada ENTREGA debe desapilar exactamente el tope. */
export function esLifo(sec: Parada[]): boolean {
  const pila: number[] = [];
  for (const p of sec) {
    if (p.tipo === "RECOGIDA") pila.push(p.pedidoId);
    else if (pila.pop() !== p.pedidoId) return false;
  }
  return true;
}

export function costoSecuencia(sec: Parada[], dist: FnDistancia): number {
  let total = 0;
  for (let k = 1; k < sec.length; k++) total += dist(sec[k - 1], sec[k]);
  return total;
}

function conPedido(sec: Parada[], pedidoId: number, pos: { i: number; j: number }): Parada[] {
  const nueva = [...sec];
  nueva.splice(pos.i, 0, { pedidoId, tipo: "RECOGIDA" });
  nueva.splice(pos.j, 0, { pedidoId, tipo: "ENTREGA" });
  return nueva;
}

/** Fuerza bruta O(n³): con ≤ 25 paradas es instantánea. Empates: gana la primera (menor i, luego menor j). */
export function mejorInsercion(
  sec: Parada[],
  pedidoId: number,
  dist: FnDistancia,
): { secuencia: Parada[]; deltaKm: number } {
  const base = costoSecuencia(sec, dist);
  let mejor: { secuencia: Parada[]; deltaKm: number } | null = null;
  for (let i = 0; i <= sec.length; i++) {
    for (let j = i + 1; j <= sec.length + 1; j++) {
      const nueva = conPedido(sec, pedidoId, { i, j });
      if (!esLifo(nueva)) continue;
      const deltaKm = costoSecuencia(nueva, dist) - base;
      if (mejor === null || deltaKm < mejor.deltaKm) mejor = { secuencia: nueva, deltaKm };
    }
  }
  if (mejor === null) throw new Error("secuencia base no es LIFO");
  return mejor;
}
