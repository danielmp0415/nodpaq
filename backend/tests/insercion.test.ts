import { describe, expect, it } from "vitest";
import { costoSecuencia, esLifo, mejorInsercion } from "../src/ruteo/insercion.js";
import type { FnDistancia, Parada } from "../src/ruteo/insercion.js";

const pos: Record<string, number> = {};
const clave = (p: Parada): string => `${p.pedidoId}${p.tipo}`;
const dist: FnDistancia = (a, b) => Math.abs((pos[clave(a)] ?? 0) - (pos[clave(b)] ?? 0));
const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });

describe("mejorInsercion", () => {
  it("ruta vacía → [R, E] con delta = distancia del pedido", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10 });
    expect(mejorInsercion([], 1, dist)).toEqual({ secuencia: [R(1), E(1)], deltaKm: 10 });
  });

  it("pedido en el camino se anida sin costo extra", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    expect(mejorInsercion([R(1), E(1)], 2, dist)).toEqual({
      secuencia: [R(1), R(2), E(2), E(1)],
      deltaKm: 0,
    });
  });

  it("descarta la secuencia no-LIFO aunque sea más barata", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 3, "2ENTREGA": 12 });
    expect(mejorInsercion([R(1), E(1)], 2, dist).secuencia).toEqual([R(1), R(2), E(2), E(1)]);
  });

  it("inserta en una ruta de 2 pedidos respetando LIFO", () => {
    Object.assign(pos, {
      "1RECOGIDA": 0, "2RECOGIDA": 1, "2ENTREGA": 9, "1ENTREGA": 10,
      "3RECOGIDA": 4, "3ENTREGA": 6,
    });
    const r = mejorInsercion([R(1), R(2), E(2), E(1)], 3, dist);
    expect(r.secuencia).toEqual([R(1), R(2), R(3), E(3), E(2), E(1)]);
    expect(r.deltaKm).toBe(0);
  });
});

describe("costoSecuencia", () => {
  it("vacía y de una parada cuestan 0", () => {
    expect(costoSecuencia([], dist)).toBe(0);
    expect(costoSecuencia([R(1)], dist)).toBe(0);
  });
});

describe("esLifo", () => {
  it("acepta anidada y rechaza cruzada", () => {
    expect(esLifo([R(1), R(2), E(2), E(1)])).toBe(true);
    expect(esLifo([R(1), R(2), E(1), E(2)])).toBe(false);
  });

  it("rechaza una ENTREGA sin su RECOGIDA en el tope", () => {
    expect(esLifo([E(1)])).toBe(false);
    expect(esLifo([R(1), E(2)])).toBe(false);
  });
});
