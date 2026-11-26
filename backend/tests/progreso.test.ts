import { describe, expect, it } from "vitest";
import { estadoOperativo } from "../src/ruteo/progreso.js";

const hecha = { completadaEn: "2026-11-26T12:00:00.000Z" };
const pendiente = { completadaEn: null };

describe("estadoOperativo", () => {
  it("ABIERTA → EN_CONSOLIDACION; los demás estados guardados se muestran tal cual, con paradas hechas de las totales", () => {
    expect(estadoOperativo("ABIERTA", [pendiente, pendiente])).toEqual({ estadoOperativo: "EN_CONSOLIDACION", progreso: { hechas: 0, total: 2 } });
    expect(estadoOperativo("PROGRAMADA", [pendiente, pendiente])).toEqual({ estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 2 } });
    expect(estadoOperativo("EN_CURSO", [hecha, pendiente])).toEqual({ estadoOperativo: "EN_CURSO", progreso: { hechas: 1, total: 2 } });
    expect(estadoOperativo("COMPLETADA", [hecha, hecha])).toEqual({ estadoOperativo: "COMPLETADA", progreso: { hechas: 2, total: 2 } });
  });
});
