import { describe, expect, it } from "vitest";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";

describe("codigoEntrega", () => {
  it("mismo id → mismo código de 6 dígitos; otro id → otro", () => {
    expect(codigoEntrega(42)).toMatch(/^\d{6}$/);
    expect(codigoEntrega(42)).toBe(codigoEntrega(42));
    expect(codigoEntrega(43)).not.toBe(codigoEntrega(42));
  });
});
