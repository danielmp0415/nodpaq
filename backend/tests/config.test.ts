import { describe, expect, it } from "vitest";
import { cargarConfig } from "../src/config.js";

describe("cargarConfig", () => {
  it("usa los valores por defecto de ruteo", () => {
    const c = cargarConfig({ JWT_SECRET: "x", CODIGO_ENTREGA_SECRET: "y" });
    expect(c.port).toBe(3000);
    expect(c.ruteo).toEqual({
      maxDesvioKm: 30,
      umbralCierreCapacidad: 0.9,
      horaCorte: 18,
      horaMinSalida: 6,
      horaFinRuta: 22,
      jornadaInicio: 9,
      jornadaFin: 17,
      ventanaHoras: 1.5,
      minutosPorParada: 20,
      minutosTrasbordo: 60,
      factorVolumetrico: 250,
    });
  });

  it("falla si falta JWT_SECRET o CODIGO_ENTREGA_SECRET", () => {
    expect(() => cargarConfig({ CODIGO_ENTREGA_SECRET: "y" })).toThrow();
    expect(() => cargarConfig({ JWT_SECRET: "x" })).toThrow();
  });
});
