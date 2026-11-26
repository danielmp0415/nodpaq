import { describe, expect, it } from "vitest";
import { aFechaLocal, codigoPedido, codigoRuta, fechaCorta, fechaLarga, hora, kg, m3, moneda } from "./formato";

describe("formato", () => {
  it("formatea como en Figma", () => {
    expect(moneda(2369.83)).toBe("RD$ 2,369.83");
    expect(kg(1200)).toBe("1,200 kg");
    expect(m3(4.5)).toBe("4.5 m³");
    expect(codigoPedido(142)).toBe("PED-0142");
    expect(codigoRuta(34)).toBe("R-0034");
    expect(fechaCorta("2026-11-20")).toBe("Vie 20 nov");
    expect(fechaLarga("2026-11-20")).toBe("Vie 20 nov 2026");
    expect(hora("2026-11-18T11:55:00.000Z")).toBe("07:55");
  });

  it("aFechaLocal no se corre de día", () => {
    expect(aFechaLocal("2026-11-20").getDate()).toBe(20);
  });
});
