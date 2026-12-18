import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estadoParada, estadoPedido, estadoRuta } from "./Insignia";

describe("estados", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 20, 10));
  });
  afterEach(() => vi.useRealTimers());

  it("estadoRuta PROGRAMADA con fecha de mañana → 'MAÑANA'; EN_CURSO → 'EN CURSO'", () => {
    expect(estadoRuta({ estadoOperativo: "PROGRAMADA", fechaRecogida: "2026-11-21" }).texto).toBe("MAÑANA");
    expect(estadoRuta({ estadoOperativo: "PROGRAMADA", fechaRecogida: "2026-11-25" }).texto).toBe("PROGRAMADA");
    expect(estadoRuta({ estadoOperativo: "EN_CURSO", fechaRecogida: "2026-11-20" }).texto).toBe("EN CURSO");
  });

  it("estadoRuta: incidencia abierta gana; estados desconocidos pasan tal cual", () => {
    expect(estadoRuta({ estadoOperativo: "EN_CURSO", fechaRecogida: "2026-11-20", incidenciaAbierta: true }).texto).toBe("INCIDENCIA");
    expect(estadoRuta({ estadoOperativo: "X", fechaRecogida: "2026-11-20" })).toEqual({ tono: "neutro", texto: "X" });
  });

  it("estadoPedido", () => {
    expect(estadoPedido("ASIGNADO").texto).toBe("ASIGNADO A RUTA");
    expect(estadoPedido("EN_TRANSITO").texto).toBe("EN TRÁNSITO");
    expect(estadoPedido("Z").texto).toBe("Z");
  });

  it("estadoParada: HECHA / AHORA / PENDIENTE", () => {
    expect(estadoParada({ hecha: true }, false).texto).toBe("HECHA");
    expect(estadoParada({ hecha: false }, true).texto).toBe("AHORA");
    expect(estadoParada({ hecha: false }, false).texto).toBe("PENDIENTE");
  });

  it("una parada guardada sin señal se ve como POR ENVIAR", () => {
    expect(estadoParada({ hecha: true, porEnviar: true }, false)).toEqual({ tono: "primario", texto: "POR ENVIAR" });
  });
});

describe("estado de una ruta atrasada", () => {
  it("estadoRuta atrasada → ATRASADA en peligro; la incidencia gana", () => {
    expect(estadoRuta({ estadoOperativo: "PROGRAMADA", fechaRecogida: "2026-11-19", atrasada: true })).toEqual({ tono: "peligro", texto: "ATRASADA" });
    expect(estadoRuta({ estadoOperativo: "PROGRAMADA", fechaRecogida: "2026-11-19", atrasada: true, incidenciaAbierta: true }).texto).toBe("INCIDENCIA");
  });
});
