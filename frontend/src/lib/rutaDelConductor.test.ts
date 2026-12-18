import { describe, expect, it } from "vitest";
import { dia, rutaFalsa } from "../test/ruta";
import { rutaDelConductor } from "./rutaDelConductor";

const hoy = dia();
const ids = (...rutas: Parameters<typeof rutaFalsa>[1][]) => rutas.map((r, i) => rutaFalsa(i + 1, { fechaRecogida: hoy, ...r }));

describe("rutaDelConductor", () => {
  it("sin EN_CURSO, la PROGRAMADA más vieja de un día anterior va antes que la de hoy", () => {
    const ayerProgramada = rutaFalsa(5, { estadoOperativo: "PROGRAMADA", fechaRecogida: dia(-1) });
    const anteayer = rutaFalsa(4, { estadoOperativo: "PROGRAMADA", fechaRecogida: dia(-2) });
    const hoyProgramada = rutaFalsa(6, { estadoOperativo: "PROGRAMADA", fechaRecogida: hoy });
    expect(rutaDelConductor([ayerProgramada, hoyProgramada], hoy)?.id).toBe(5);
    expect(rutaDelConductor([hoyProgramada, ayerProgramada, anteayer], hoy)?.id).toBe(4);
  });

  it("prefiere la EN_CURSO aunque sea de ayer", () => {
    const rutas = [rutaFalsa(1, { fechaRecogida: dia(-1) }), rutaFalsa(2, { estadoOperativo: "PROGRAMADA", fechaRecogida: hoy })];
    expect(rutaDelConductor(rutas, hoy)?.id).toBe(1);
  });

  it("sin EN_CURSO, la primera de hoy sin completar", () => {
    const rutas = ids({ estadoOperativo: "COMPLETADA" }, { estadoOperativo: "PROGRAMADA" }, { estadoOperativo: "EN_CONSOLIDACION" });
    expect(rutaDelConductor(rutas, hoy)?.id).toBe(2);
  });

  it("si las de hoy están completadas, la última; las de otros días no cuentan", () => {
    const rutas = [rutaFalsa(9, { estadoOperativo: "PROGRAMADA", fechaRecogida: dia(1) }), ...ids({ estadoOperativo: "COMPLETADA" }, { estadoOperativo: "COMPLETADA" })];
    expect(rutaDelConductor(rutas, hoy)?.id).toBe(2);
    expect(rutaDelConductor([rutas[0] as never], hoy)).toBeUndefined();
  });
});
