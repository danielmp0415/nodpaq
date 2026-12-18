export type TipoParada = "RECOGIDA" | "ENTREGA" | "DEVOLUCION";
/** DEVOLUCION: tras una entrega fallida, vuelta al punto de recogida al final de la ruta (sin ventana ni carga nueva). */
export type Parada = { pedidoId: number; tipo: TipoParada };
const TIPOS: string[] = ["RECOGIDA", "ENTREGA", "DEVOLUCION"];
/** El tipo guardado en `parada.tipo_parada`; lo desconocido se toma como RECOGIDA, como antes. */
export const tipoParada = (t: string): TipoParada => (TIPOS.includes(t) ? (t as TipoParada) : "RECOGIDA");
export type FnDistancia = (a: Parada, b: Parada) => number;
/** `factible` agrega reglas a la de recoger antes de entregar (p. ej. ventanas horarias). */
export type Contexto = { km: FnDistancia; factible?: (sec: Parada[]) => boolean };
type Insercion = { secuencia: Parada[]; deltaKm: number };

/** Tope de pasadas de `optimizar`; en la práctica converge en 2 o 3. */
const MAX_PASADAS = 10;
// Evita ciclos por diferencias de redondeo entre secuencias de igual costo.
const EPSILON = 1e-9;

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

/** Fuerza bruta O(n³): con ≤ 25 paradas es instantánea. La única regla es recoger antes de entregar (i < j);
 * sin LIFO, la carga puede tener que moverse para descargar, a cambio de rutas más cortas.
 * Empates: gana la primera (menor i, luego menor j). Si ninguna es factible, deltaKm = Infinity. */
export function mejorInsercion(sec: Parada[], pedidoId: number, ctx: Contexto): Insercion {
  const base = costoSecuencia(sec, ctx.km);
  let mejor: Insercion = { secuencia: [...sec, { pedidoId, tipo: "RECOGIDA" }, { pedidoId, tipo: "ENTREGA" }], deltaKm: Infinity };
  for (let i = 0; i <= sec.length; i++) {
    for (let j = i + 1; j <= sec.length + 1; j++) {
      const nueva = conPedido(sec, pedidoId, { i, j });
      const deltaKm = costoSecuencia(nueva, ctx.km) - base;
      if (deltaKm < mejor.deltaKm && (ctx.factible?.(nueva) ?? true)) mejor = { secuencia: nueva, deltaKm };
    }
  }
  return mejor;
}

/** Búsqueda local "sacar y volver a meter": cada pedido se saca y se reinserta en su mejor lugar
 * mientras la ruta se acorte y siga siendo factible. Nunca devuelve una ruta más larga que la recibida. */
export function optimizar(sec: Parada[], ctx: Contexto): Parada[] {
  let actual = sec;
  let costo = costoSecuencia(sec, ctx.km);
  for (let pasada = 0; pasada < MAX_PASADAS; pasada++) {
    let mejoro = false;
    for (const id of new Set(actual.map((p) => p.pedidoId))) {
      const { secuencia, deltaKm } = mejorInsercion(actual.filter((p) => p.pedidoId !== id), id, ctx);
      const c = costoSecuencia(secuencia, ctx.km);
      if (Number.isFinite(deltaKm) && c < costo - EPSILON) [actual, costo, mejoro] = [secuencia, c, true];
    }
    if (!mejoro) break;
  }
  return actual;
}
