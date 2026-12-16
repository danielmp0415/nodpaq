import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { simularObservador } from "../test/observador";
import { avance, useParallax } from "./useParallax";

function Banda({ intensidad = 10 }: { intensidad?: number }) {
  const marco = useRef<HTMLElement>(null);
  const foto = useRef<HTMLImageElement>(null);
  useParallax(marco, foto, intensidad);
  return <section ref={marco} data-testid="marco"><img ref={foto} alt="" /></section>;
}

const caja = (top: number, height = 400) => ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) });

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => { f(0); return 1; });
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("innerWidth", 1440);
});

describe("avance", () => {
  it("-1 al asomar por abajo, 0 centrado y 1 al irse por arriba", () => {
    const el = document.createElement("div");
    const con = (top: number) => { el.getBoundingClientRect = () => caja(top); return avance(el, 800); };
    expect(con(800)).toBe(-1);
    expect(con(200)).toBe(0);
    expect(con(-400)).toBe(1);
    expect(con(-2000)).toBe(1);
  });
});

describe("useParallax", () => {
  it("mueve la foto solo con la banda en pantalla, y a la mitad en el teléfono", () => {
    const { mostrar } = simularObservador();
    const { getByTestId, container } = render(<Banda />);
    const marco = getByTestId("marco");
    const foto = container.querySelector("img")!;
    marco.getBoundingClientRect = () => caja(800);
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(foto.style.transform).toBe("");
    act(() => mostrar(marco));
    expect(foto.style.transform).toBe("translate3d(0, -10.00%, 0)");
    marco.getBoundingClientRect = () => caja(200);
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(foto.style.transform).toBe("translate3d(0, 0.00%, 0)");
    vi.stubGlobal("innerWidth", 390);
    marco.getBoundingClientRect = () => caja(-400);
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(foto.style.transform).toBe("translate3d(0, 5.00%, 0)");
  });

  it("con «reducir movimiento» o sin IntersectionObserver la foto queda quieta", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    simularObservador();
    const a = render(<Banda />);
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(a.container.querySelector("img")!.style.transform).toBe("");
    a.unmount();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("IntersectionObserver", undefined);
    const b = render(<Banda />);
    expect(b.container.querySelector("img")!.style.transform).toBe("");
  });

  it("al desmontar deja de escuchar el scroll", () => {
    const { desconectar } = simularObservador();
    const quitar = vi.spyOn(window, "removeEventListener");
    render(<Banda />).unmount();
    expect(desconectar).toHaveBeenCalled();
    expect(quitar).toHaveBeenCalledWith("scroll", expect.any(Function));
  });
});
