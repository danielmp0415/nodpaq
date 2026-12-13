import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { Consolidacion } from "./Consolidacion";

type Llamada = (entradas: Array<{ isIntersecting: boolean }>) => void;

function simularObservador() {
  const registro: { avisar?: Llamada; desconectado: number } = { desconectado: 0 };
  class Observador {
    constructor(avisar: Llamada) { registro.avisar = avisar; }
    observe() { /* el test decide cuándo avisa */ }
    disconnect() { registro.desconectado += 1; }
  }
  vi.stubGlobal("IntersectionObserver", Observador);
  return registro;
}

const diagrama = () => screen.getByRole("img", { name: /Tres pedidos de clientes distintos/ });
const activo = () => diagrama().parentElement?.className.includes("activo");

describe("Consolidacion", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("describe el diagrama y muestra los tres pedidos, la ocupación y las entregas", () => {
    render(<Consolidacion />);
    expect(screen.getByText("Cliente A · 1.2 t")).toBeTruthy();
    expect(screen.getByText("92 %")).toBeTruthy();
    expect(screen.getByText("Tres pedidos, un camión, una ruta.")).toBeTruthy();
    expect(diagrama().querySelectorAll("circle[r='13']")).toHaveLength(3);
  });

  it("espera a entrar en pantalla para animarse y deja de observar", () => {
    const registro = simularObservador();
    render(<Consolidacion />);
    expect(activo()).toBe(false);
    act(() => registro.avisar?.([{ isIntersecting: false }]));
    expect(activo()).toBe(false);
    act(() => registro.avisar?.([{ isIntersecting: true }]));
    expect(activo()).toBe(true);
    expect(registro.desconectado).toBeGreaterThan(0);
  });

  it("sin IntersectionObserver se anima de inmediato", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Consolidacion />);
    expect(activo()).toBe(true);
  });
});
