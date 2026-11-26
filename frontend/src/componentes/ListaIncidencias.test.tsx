import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { IncidenciaDTO } from "../api/incidencias";
import { ListaIncidencias, hace } from "./ListaIncidencias";

const base: IncidenciaDTO = {
  id: 12, tipo: { id: 1, nombre: "Camión averiado" }, pedidoId: 3, rutaId: 7, placa: "L-1", transportista: "Transportes Rápidos",
  conductor: null, paradasPendientes: 2, clientesAfectados: 1, detalle: "x", requiereReasignacion: true, estado: "ABIERTA",
  creadaEn: new Date(Date.now() - 5 * 60_000).toISOString(), resueltaEn: null, notaResolucion: null,
};

describe("ListaIncidencias", () => {
  it("muestra id, tipo, ruta · transportista, antigüedad y estado; marca la seleccionada", async () => {
    const alSeleccionar = vi.fn();
    render(<ListaIncidencias incidencias={[base, { ...base, id: 13, rutaId: null, estado: "RESUELTA" }]} seleccionada={12} alSeleccionar={alSeleccionar} />);
    expect(screen.getByText("INC-0012")).toBeTruthy();
    expect(screen.getByText("R-0007 · Transportes Rápidos")).toBeTruthy();
    expect(screen.getByText("Sin ruta")).toBeTruthy();
    expect(screen.getAllByText("hace 5 min")).toHaveLength(2);
    expect(screen.getByText("RESUELTA")).toBeTruthy();
    expect(screen.getAllByRole("button")[0]?.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getAllByRole("button")[1]);
    expect(alSeleccionar).toHaveBeenCalledWith(13);
  });

  it("hace(): minutos, horas y días", () => {
    const ahora = new Date("2026-11-20T12:00:00Z");
    expect(hace("2026-11-20T09:00:00Z", ahora)).toBe("hace 3 h");
    expect(hace("2026-11-17T12:00:00Z", ahora)).toBe("hace 3 d");
    expect(hace("2026-11-20T12:00:00Z", ahora)).toBe("hace 0 min");
  });
});
