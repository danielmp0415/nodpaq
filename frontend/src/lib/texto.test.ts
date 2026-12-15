import { describe, expect, it } from "vitest";
import { contiene, nombreCorto } from "./texto";

describe("texto", () => {
  it("nombreCorto toma el texto antes de la primera coma", () => {
    expect(nombreCorto("Villa Mella, Santo Domingo Norte, RD")).toBe("Villa Mella");
    expect(nombreCorto("  Herrera ")).toBe("Herrera");
  });
});

describe("contiene", () => {
  it("ignora mayúsculas, tildes y espacios; vacía coincide; los nulos no", () => {
    expect(contiene(["Fletes Ozama"], "  ozáma ")).toBe(true);
    expect(contiene([null, "Transportes Ñame"], "ñame")).toBe(true);
    expect(contiene(["Fletes"], "")).toBe(true);
    expect(contiene([null], "x")).toBe(false);
    expect(contiene(["Fletes"], "yaque")).toBe(false);
  });
});
