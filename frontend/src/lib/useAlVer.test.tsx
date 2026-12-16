import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { simularObservador } from "../test/observador";
import { useAlVer } from "./useAlVer";
import { useSeccionActiva } from "./useSeccionActiva";

function Caja() {
  const ref = useRef<HTMLDivElement>(null);
  return <div ref={ref} data-testid="caja">{useAlVer(ref) ? "visto" : "oculto"}</div>;
}

describe("useAlVer", () => {
  it("sin IntersectionObserver se da por visto", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Caja />);
    expect(screen.getByText("visto")).toBeTruthy();
  });

  it("con «reducir movimiento» se da por visto", () => {
    simularObservador();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<Caja />);
    expect(screen.getByText("visto")).toBeTruthy();
  });

  it("espera a que entre en pantalla y deja de observar", () => {
    const { mostrar, desconectar } = simularObservador();
    render(<Caja />);
    const caja = screen.getByTestId("caja");
    act(() => mostrar(caja, false));
    expect(caja.textContent).toBe("oculto");
    act(() => mostrar(caja));
    expect(caja.textContent).toBe("visto");
    expect(desconectar).toHaveBeenCalled();
  });
});

function Menu() {
  return (
    <>
      <p data-testid="activa">{useSeccionActiva(["a", "b"]) ?? "ninguna"}</p>
      <section id="a" /><section id="b" />
    </>
  );
}

describe("useSeccionActiva", () => {
  it("marca la primera sección visible en el orden dado y ninguna cuando sale", () => {
    const { mostrar } = simularObservador();
    render(<Menu />);
    const [a, b] = ["a", "b"].map((id) => document.getElementById(id)!);
    const activa = () => screen.getByTestId("activa").textContent;
    expect(activa()).toBe("ninguna");
    act(() => mostrar(b));
    expect(activa()).toBe("b");
    act(() => mostrar(a));
    expect(activa()).toBe("a");
    act(() => { mostrar(a, false); mostrar(b, false); });
    expect(activa()).toBe("ninguna");
  });

  it("sin IntersectionObserver no marca nada", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Menu />);
    expect(screen.getByTestId("activa").textContent).toBe("ninguna");
  });
});
