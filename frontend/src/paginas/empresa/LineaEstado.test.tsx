import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { avance, LineaEstado } from "./LineaEstado";

const PASOS = [
  { texto: "Asignado a ruta", detalle: "Sáb 3 oct 14:20" },
  { texto: "En tránsito", detalle: "previsto Jue 8 oct 07:00" },
  { texto: "Entregado", detalle: null },
];

describe("avance", () => {
  it("pone el camión en el primer poste, pasado el intermedio o en el último", () => {
    expect(avance(0, 3)).toBe(0);
    expect(avance(1, 3)).toBe(62.5);
    expect(avance(2, 3)).toBe(100);
    expect(avance(3, 3)).toBe(100);
  });

  it("deja el camión al inicio si el pedido se canceló o hay un solo paso", () => {
    expect(avance(-1, 3)).toBe(0);
    expect(avance(1, 1)).toBe(0);
  });
});

describe("LineaEstado", () => {
  it("muestra los postes KM y marca el paso actual", () => {
    render(<LineaEstado pasos={PASOS} actual={1} />);
    expect(screen.getByText("KM 1")).toBeTruthy();
    expect(screen.getByText("KM 3")).toBeTruthy();
    const actual = screen.getByText("En tránsito").closest("li");
    expect(actual?.getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("Asignado a ruta").closest("li")?.className).toMatch(/hecho/);
  });

  it("dibuja el camión en su tramo y lo quita si el pedido se canceló", () => {
    const { container, rerender } = render(<LineaEstado pasos={PASOS} actual={1} />);
    const linea = container.firstElementChild as HTMLElement;
    expect(linea.style.getPropertyValue("--avance")).toBe("62.5%");
    expect(container.querySelector("svg")).toBeTruthy();
    rerender(<LineaEstado pasos={PASOS} actual={-1} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByText("Entregado").closest("li")?.getAttribute("aria-current")).toBeNull();
  });
});
