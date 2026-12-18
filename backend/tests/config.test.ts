import { describe, expect, it } from "vitest";
import { cargarConfig } from "../src/config.js";

describe("cargarConfig", () => {
  it("los jobs automáticos corren salvo JOBS_AUTOMATICOS=no; otro valor se rechaza", () => {
    const base = { JWT_SECRET: "x", CODIGO_ENTREGA_SECRET: "y" };
    expect(cargarConfig(base).jobsAutomaticos).toBe(true);
    expect(cargarConfig({ ...base, JOBS_AUTOMATICOS: "no" }).jobsAutomaticos).toBe(false);
    expect(() => cargarConfig({ ...base, JOBS_AUTOMATICOS: "false" })).toThrow();
  });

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
      minutosPorParada: 20,
      minutosTrasbordo: 60,
      minutosAtrasoRuta: 60,
      factorVolumetrico: 250,
    });
  });

  it("falla si falta JWT_SECRET o CODIGO_ENTREGA_SECRET", () => {
    expect(() => cargarConfig({ CODIGO_ENTREGA_SECRET: "y" })).toThrow();
    expect(() => cargarConfig({ JWT_SECRET: "x" })).toThrow();
  });

  it("en producción exige secretos de 32 caracteres o más", () => {
    const largo = "x".repeat(32);
    const prod = { NODE_ENV: "production", JWT_SECRET: largo, CODIGO_ENTREGA_SECRET: largo };
    expect(cargarConfig(prod).simulaciones).toBe(false);
    expect(() => cargarConfig({ ...prod, JWT_SECRET: "corto" })).toThrow(/JWT_SECRET/);
    expect(() => cargarConfig({ ...prod, CODIGO_ENTREGA_SECRET: "x".repeat(31) })).toThrow(/CODIGO_ENTREGA_SECRET/);
    expect(cargarConfig({ JWT_SECRET: "x", CODIGO_ENTREGA_SECRET: "y" }).simulaciones).toBe(true);
  });
});
