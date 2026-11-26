import { describe, expect, it } from "vitest";
import { nombreCorto } from "./texto";

describe("texto", () => {
  it("nombreCorto toma el texto antes de la primera coma", () => {
    expect(nombreCorto("Villa Mella, Santo Domingo Norte, RD")).toBe("Villa Mella");
    expect(nombreCorto("  Herrera ")).toBe("Herrera");
  });
});
