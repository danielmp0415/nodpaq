import { describe, expect, it } from "vitest";
import { cotizar, cotizarRuta, pesoCobrable } from "../src/ruteo/pricing.js";
import type { FnDistancia, Parada } from "../src/ruteo/insercion.js";

const pos: Record<string, number> = {};
const clave = (p: Parada): string => `${p.pedidoId}${p.tipo}`;
const dist: FnDistancia = (a, b) => Math.abs((pos[clave(a)] ?? 0) - (pos[clave(b)] ?? 0));
const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });
const datos = (pesos: [number, number][]): { pesosKg: Map<number, number>; dist: FnDistancia; costoPorKm: number } => ({
  pesosKg: new Map(pesos),
  dist,
  costoPorKm: 5000,
});

describe("cotizar", () => {
  it("pedido solo paga el 100% de la ruta", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10 });
    expect(cotizar([R(1), E(1)], 1, datos([[1, 1000]]))).toEqual({
      precio: 50000,
      precioIndividual: 50000,
      distanciaPedidoKm: 10,
      tonKm: 10,
      costoRutaAlCotizar: 50000,
      participacion: 1,
    });
  });

  it("pedido consolidado paga menos que viajando solo", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    const c = cotizar([R(1), R(2), E(2), E(1)], 2, datos([[1, 1000], [2, 1000]]));
    expect(c.precio).toBe(18750);
    expect(c.precioIndividual).toBe(30000);
    expect(c.precio).toBeLessThan(c.precioIndividual);
  });

  it("sin ton-km (recogida y entrega en el mismo punto) reparte por peso; el tope del envío solo (0 km) lo deja en 0", () => {
    Object.assign(pos, { "1RECOGIDA": 5, "1ENTREGA": 5, "2RECOGIDA": 9, "2ENTREGA": 9 });
    const c = cotizar([R(1), E(1), R(2), E(2)], 1, datos([[1, 1000], [2, 3000]]));
    expect(c.participacion).toBe(0.25);
    expect(c.precio).toBe(0);
  });

  it("nunca cobra más que el envío solo aunque el recorrido dentro del camión sea más largo", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 3 });
    // 2 viaja de 2 a 10 dentro de la ruta (8 km) pero solo serían 1 km.
    const c = cotizar([R(1), R(2), E(1), E(2)], 2, datos([[1, 10], [2, 5000]]));
    expect(c.precioIndividual).toBe(5000);
    expect(c.precio).toBe(5000);
  });

  it("lanza error si el pedido no está en la secuencia o falta su peso", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10 });
    expect(() => cotizar([R(1), E(1)], 9, datos([[1, 1000], [9, 1]]))).toThrow();
    expect(() => cotizar([R(1), E(1)], 1, datos([]))).toThrow();
  });
});

describe("pesoCobrable", () => {
  it("carga densa: manda el peso real", () => {
    expect(pesoCobrable({ pesoKg: 2000, volumenM3: 1 })).toBe(2000);
  });

  it("carga liviana y voluminosa: manda el peso volumétrico (250 kg/m³)", () => {
    expect(pesoCobrable({ pesoKg: 100, volumenM3: 4 })).toBe(1000);
  });
});

describe("cotizarRuta", () => {
  it("cotiza todos los pedidos y los precios suman el costo de la ruta si nadie toca el tope", () => {
    Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
    const m = cotizarRuta([R(1), R(2), E(2), E(1)], datos([[1, 1000], [2, 1000]]));
    expect([...m.keys()]).toEqual([1, 2]);
    expect(m.get(1)!.precio + m.get(2)!.precio).toBe(50000);
  });
});
