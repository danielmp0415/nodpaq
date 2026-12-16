import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Resenas } from "./Resenas";
import { RESENAS } from "../../datos/resenas-demo";

const scrollTo = vi.fn();

function medidas({ pista = 900, tarjeta = 300 } = {}) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get(this: HTMLElement) { return this.tagName === "UL" ? pista : 0; } });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get(this: HTMLElement) { return this.tagName === "LI" ? tarjeta : 0; } });
}

function movimientoReducido(si: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: si && q.includes("reduce"), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

const puntos = () => within(screen.getByRole("region", { name: /así lo contarían/i })).getAllByRole("button", { name: /ir a la opinión/i });
const actual = () => puntos().findIndex((b) => b.getAttribute("aria-current") === "true");

beforeEach(() => {
  vi.useFakeTimers();
  scrollTo.mockClear();
  HTMLElement.prototype.scrollTo = scrollTo;
  medidas();
  movimientoReducido(false);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Resenas", () => {
  it("muestra las seis opiniones y el aviso de que son de ejemplo", () => {
    render(<Resenas />);
    expect(screen.getAllByRole("listitem")).toHaveLength(RESENAS.length);
    expect(screen.getByText(/opiniones de ejemplo/i, { selector: "span" })).toBeTruthy();
    expect(screen.getByText(/en producción, aquí se muestran reseñas reales/i)).toBeTruthy();
    expect(screen.getByText("MR")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "4 de 5, de ejemplo" })).toHaveLength(2);
  });

  it("con tres tarjetas visibles hay cuatro posiciones y las flechas dan la vuelta", () => {
    render(<Resenas />);
    expect(puntos()).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Opinión anterior" }));
    expect(actual()).toBe(3);
    fireEvent.click(screen.getByRole("button", { name: "Opinión siguiente" }));
    expect(actual()).toBe(0);
    fireEvent.click(puntos()[2]);
    expect(actual()).toBe(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: "smooth" });
  });

  it("se maneja con las flechas del teclado", () => {
    render(<Resenas />);
    const pista = screen.getByRole("list", { name: "Opiniones de ejemplo" });
    fireEvent.keyDown(pista, { key: "ArrowRight" });
    expect(actual()).toBe(1);
    fireEvent.keyDown(pista, { key: "ArrowLeft" });
    expect(actual()).toBe(0);
    fireEvent.keyDown(pista, { key: "Enter" });
    expect(actual()).toBe(0);
  });

  it("avanza sola cada 6 s y se pausa con el puntero encima", () => {
    render(<Resenas />);
    const seccion = screen.getByRole("region", { name: /así lo contarían/i });
    act(() => { vi.advanceTimersByTime(6000); });
    expect(actual()).toBe(1);
    fireEvent.mouseEnter(seccion);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(actual()).toBe(1);
    fireEvent.mouseLeave(seccion);
    act(() => { vi.advanceTimersByTime(6000); });
    expect(actual()).toBe(2);
  });

  it("se pausa mientras el foco está dentro", () => {
    render(<Resenas />);
    const flecha = screen.getByRole("button", { name: "Opinión siguiente" });
    fireEvent.focus(flecha);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(actual()).toBe(0);
    fireEvent.blur(flecha);
    act(() => { vi.advanceTimersByTime(6000); });
    expect(actual()).toBe(1);
  });

  it("no avanza sola con «reducir movimiento»", () => {
    movimientoReducido(true);
    render(<Resenas />);
    act(() => { vi.advanceTimersByTime(18000); });
    expect(actual()).toBe(0);
  });

  it("en móvil (una tarjeta visible) hay una posición por opinión", () => {
    medidas({ pista: 320, tarjeta: 300 });
    render(<Resenas />);
    expect(puntos()).toHaveLength(RESENAS.length);
  });

  it("sin medidas (aún sin maquetar) asume una tarjeta visible", () => {
    medidas({ pista: 0, tarjeta: 0 });
    render(<Resenas />);
    expect(puntos()).toHaveLength(RESENAS.length);
  });
});
