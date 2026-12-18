import { describe, expect, it, vi } from "vitest";
import { aFechaLocal, codigoIncidencia, iniciales, codigoPedido, codigoRuta, decimal1, diaLocal, fechaCorta, fechaLarga, hora, kg, m3, mesActual, mesCorto, moneda, nombreMes, porcentaje2, ultimosMeses } from "./formato";

describe("formato", () => {
  it("formatea como en Figma", () => {
    expect(moneda(2369.83)).toBe("RD$ 2,369.83");
    expect(kg(1200)).toBe("1,200 kg");
    expect(m3(4.5)).toBe("4.5 m³");
    expect(codigoPedido(142)).toBe("PED-0142");
    expect(codigoIncidencia(12)).toBe("INC-0012");
    expect(codigoRuta(34)).toBe("R-0034");
    expect(fechaCorta("2026-11-20")).toBe("Vie 20 nov");
    expect(fechaCorta("2026-11-21T02:00:00Z")).toBe("Vie 20 nov"); // 22:00 del viernes en Santo Domingo
    expect(fechaLarga("2026-11-20")).toBe("Vie 20 nov 2026");
    expect(hora("2026-11-18T11:55:00.000Z")).toBe("07:55");
  });

  it("moneda pone el signo menos delante", () => {
    expect(moneda(-5)).toBe("-RD$ 5.00");
  });

  it("fechaCorta de un instante y de su día local coinciden", () => {
    const x = "2026-11-21T02:00:00Z";
    expect(fechaCorta(diaLocal(x))).toBe(fechaCorta(x));
    expect(fechaLarga(x)).toBe("Vie 20 nov 2026");
  });

  it("aFechaLocal no se corre de día", () => {
    expect(aFechaLocal("2026-11-20").getDate()).toBe(20);
  });

  it("diaLocal usa el día de Santo Domingo, no el de UTC", () => {
    expect(diaLocal("2026-11-21T02:00:00Z")).toBe("2026-11-20"); // 22:00 del 20 en UTC−4
    expect(porcentaje2(0.3857)).toBe("38.57 %");
    expect(decimal1(54)).toBe("54.0");
  });
});

it("moneda: un negativo que redondea a cero no lleva signo", () => {
  expect(moneda(-0.001)).toBe("RD$ 0.00");
});

describe("meses", () => {
  it("nombreMes y mesCorto de un \"AAAA-MM\"", () => {
    expect(nombreMes("2026-10")).toBe("octubre");
    expect(nombreMes("2027-01")).toBe("enero");
    expect(mesCorto("2026-10")).toBe("oct");
  });

  it("nombreMes sin argumento es el mes actual", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T02:00:00Z")); // 30 nov 22:00 en Santo Domingo
    expect(nombreMes()).toBe("noviembre");
    expect(mesActual()).toBe("2026-11");
  });

  it("ultimosMeses cruza el año, del más viejo al más nuevo", () => {
    expect(ultimosMeses(3, "2027-01")).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(ultimosMeses(12, "2026-12")).toHaveLength(12);
    expect(ultimosMeses(12, "2026-12")[0]).toBe("2026-01");
  });

  it("ultimosMeses termina por defecto en el mes actual", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
    expect(ultimosMeses(2)).toEqual(["2026-12", "2027-01"]);
  });
});

describe("iniciales", () => {
  it("toma las dos primeras palabras con mayúscula", () => {
    expect(iniciales("Distribuidora Caribe SRL")).toBe("DC");
    expect(iniciales("Transportes de Duarte SRL")).toBe("TD");
    expect(iniciales("Ángela")).toBe("Á");
  });
});
