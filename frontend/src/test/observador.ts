import { vi } from "vitest";

type Llamada = (entradas: Partial<IntersectionObserverEntry>[]) => void;

/** IntersectionObserver falso: `mostrar(el, visible)` avisa a los observadores que vigilan `el`. */
export function simularObservador() {
  const vigilados: { el: Element; avisar: Llamada; opciones?: IntersectionObserverInit }[] = [];
  const desconectar = vi.fn();
  class Falso {
    constructor(private avisar: Llamada, private opciones?: IntersectionObserverInit) {}
    observe(el: Element) { vigilados.push({ el, avisar: this.avisar, opciones: this.opciones }); }
    disconnect() { desconectar(); }
    unobserve() {}
  }
  vi.stubGlobal("IntersectionObserver", Falso);
  const mostrar = (el: Element, visible = true) =>
    vigilados.filter((v) => v.el === el).forEach((v) => v.avisar([{ target: el, isIntersecting: visible }]));
  return { mostrar, vigilados, desconectar };
}
