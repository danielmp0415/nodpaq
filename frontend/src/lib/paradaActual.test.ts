import { describe, expect, it } from "vitest";
import { paradaActual } from "./paradaActual";

describe("paradaActual", () => {
  it("devuelve la primera sin completadaEn, o null si están todas", () => {
    expect(paradaActual([{ completadaEn: "2026-11-12T12:00:00Z" }, { completadaEn: null }, { completadaEn: null }])).toBe(1);
    expect(paradaActual([{ completadaEn: "2026-11-12T12:00:00Z" }])).toBeNull();
    expect(paradaActual([])).toBeNull();
  });
});
