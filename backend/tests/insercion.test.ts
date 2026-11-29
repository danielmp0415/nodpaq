import { describe, expect, it } from "vitest";
import { costoSecuencia, mejorInsercion, optimizar } from "../src/ruteo/insercion.js";
import type { FnDistancia, Parada } from "../src/ruteo/insercion.js";

const pos: Record<string, number> = {};
const clave = (p: Parada): string => `${p.pedidoId}${p.tipo}`;
const dist: FnDistancia = (a, b) => Math.abs((pos[clave(a)] ?? 0) - (pos[clave(b)] ?? 0));
const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });
const ctx = { km: dist };

/** Cada ENTREGA va después de su RECOGIDA y cada pedido aparece una vez de cada tipo. */
function precedenciaOk(sec: Parada[]): boolean {
  const recogidos = new Set<number>();
  for (const p of sec) {
    if (p.tipo === "RECOGIDA") recogidos.add(p.pedidoId);
    else if (!recogidos.has(p.pedidoId)) return false;
  }
  return sec.length === 2 * recogidos.size;
}

describe("mejorInsercion", () => {
  it("ruta vacía → [R, E] con delta = distancia del pedido", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10 });
    expect(mejorInsercion([], 1, ctx)).toEqual({ secuencia: [R(1), E(1)], deltaKm: 10 });
  });

  it("pedido en el camino se anida sin costo extra", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    expect(mejorInsercion([R(1), E(1)], 2, ctx)).toEqual({ secuencia: [R(1), R(2), E(2), E(1)], deltaKm: 0 });
  });

  it("sin LIFO: acepta la secuencia cruzada si es la más barata", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 3, "2ENTREGA": 12 });
    const r = mejorInsercion([R(1), E(1)], 2, ctx);
    expect(r.secuencia).toEqual([R(1), R(2), E(1), E(2)]);
    expect(r.deltaKm).toBe(2);
  });
});

describe("optimizar", () => {
  it("reordena una ruta mala y nunca la alarga", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 1, "2ENTREGA": 9 });
    const mala = [R(2), E(2), R(1), E(1)]; // 1→9→0→10 = 8 + 9 + 10 = 27
    const r = optimizar(mala, ctx);
    expect(costoSecuencia(r, dist)).toBe(10);
    expect(precedenciaOk(r)).toBe(true);
  });

  it("deja igual una ruta que ya es óptima", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    const optima = [R(1), R(2), E(2), E(1)];
    expect(optimizar(optima, ctx)).toEqual(optima);
  });

  it("con varios pedidos respeta recoger antes de entregar y no empeora", () => {
    Object.assign(pos, {
      "1RECOGIDA": 5, "1ENTREGA": 1, "2RECOGIDA": 0, "2ENTREGA": 9,
      "3RECOGIDA": 7, "3ENTREGA": 2, "4RECOGIDA": 3, "4ENTREGA": 8,
    });
    const sec = [R(1), E(1), R(2), E(2), R(3), E(3), R(4), E(4)];
    const r = optimizar(sec, ctx);
    expect(precedenciaOk(r)).toBe(true);
    expect(costoSecuencia(r, dist)).toBeLessThan(costoSecuencia(sec, dist));
  });

  it("ruta vacía queda vacía", () => {
    expect(optimizar([], ctx)).toEqual([]);
  });
});

describe("con factibilidad", () => {
  it("mejorInsercion salta las posiciones no factibles y devuelve Infinity si no hay ninguna", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    // Regla de ejemplo: el pedido 2 debe recogerse primero.
    const primero2 = { km: dist, factible: (s: Parada[]) => s[0].pedidoId === 2 };
    expect(mejorInsercion([R(1), E(1)], 2, primero2).secuencia).toEqual([R(2), R(1), E(2), E(1)]);
    expect(mejorInsercion([R(1), E(1)], 2, { km: dist, factible: () => false }).deltaKm).toBe(Infinity);
  });

  it("optimizar no acepta una mejora que rompe la factibilidad", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 1, "2ENTREGA": 9 });
    const mala = [R(2), E(2), R(1), E(1)];
    const r = optimizar(mala, { km: dist, factible: (s) => s[0].pedidoId === 2 && s[1].tipo === "ENTREGA" });
    expect(r).toEqual(mala);
  });
});

describe("costoSecuencia", () => {
  it("vacía y de una parada cuestan 0", () => {
    expect(costoSecuencia([], dist)).toBe(0);
    expect(costoSecuencia([R(1)], dist)).toBe(0);
  });
});
