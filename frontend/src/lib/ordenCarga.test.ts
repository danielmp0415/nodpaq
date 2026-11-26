import { expect, it } from "vitest";
import { ordenCarga } from "./ordenCarga";

const p = (tipo: "RECOGIDA" | "ENTREGA", pedidoId: number) => ({ tipo, pedidoId });

it("ordenCarga: lo último que se carga es lo primero que se entrega", () => {
  const paradas = [p("RECOGIDA", 142), p("RECOGIDA", 140), p("RECOGIDA", 144), p("ENTREGA", 144), p("ENTREGA", 140), p("ENTREGA", 142)];
  expect(ordenCarga(paradas)).toEqual([
    { pedidoId: 142, seCarga: 1, sale: 3 },
    { pedidoId: 140, seCarga: 2, sale: 2 },
    { pedidoId: 144, seCarga: 3, sale: 1 },
  ]);
});

it("ordenCarga ignora paradas sin pedido", () => {
  expect(ordenCarga([{ tipo: "RECOGIDA" }, p("RECOGIDA", 1), p("ENTREGA", 1)])).toEqual([{ pedidoId: 1, seCarga: 1, sale: 1 }]);
});
