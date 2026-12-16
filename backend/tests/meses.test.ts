import { describe, expect, it } from "vitest";
import { claveMes, esquemaMes, porMes, rangoDeMes, ultimos12 } from "../src/lib/meses.js";

describe("meses", () => {
  it("ultimos12 cruza el año y termina en el mes actual", () => {
    const r = ultimos12(new Date(2026, 0, 10));
    expect(r).toHaveLength(12);
    expect(r[0]).toBe("2025-02");
    expect(r[10]).toBe("2025-12");
    expect(r[11]).toBe("2026-01");
  });

  it("rangoDeMes cubre el mes completo, también diciembre", () => {
    expect(rangoDeMes("2026-12")).toEqual({ gte: new Date(2026, 11, 1), lt: new Date(2027, 0, 1) });
  });

  it("claveMes usa hora local", () => {
    expect(claveMes(new Date(2026, 9, 31, 23, 59))).toBe("2026-10");
  });

  it("porMes suma por mes alineado, 0 si no hay", () => {
    const filas = [{ f: new Date(2026, 9, 3), v: 5 }, { f: new Date(2026, 9, 20), v: 2 }, { f: new Date(2020, 0, 1), v: 9 }];
    expect(porMes(filas, { fecha: (x) => x.f, valor: (x) => x.v }, ["2026-09", "2026-10"])).toEqual([0, 7]);
  });

  it("esquemaMes valida formato, rango y que no sea futuro", () => {
    for (const malo of ["2026-13", "2026-00", "26-10", "hola", "2999-01"]) expect(esquemaMes.safeParse(malo).success).toBe(false);
    expect(esquemaMes.safeParse(claveMes(new Date())).success).toBe(true);
  });
});
