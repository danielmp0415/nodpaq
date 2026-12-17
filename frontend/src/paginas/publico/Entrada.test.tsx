import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { montarSinSesion } from "../../test/montar";
import { Entrada, TIEMPOS_ENTRADA } from "./Entrada";

const ORIGINALES = { ...TIEMPOS_ENTRADA };
const entrada = () => document.querySelector("[data-entrada]");
const conMovimiento = () => vi.stubGlobal("matchMedia", () => ({ matches: false }));

describe("Entrada", () => {
  beforeEach(() => { sessionStorage.clear(); Object.assign(TIEMPOS_ENTRADA, { armado: 0, abrir: 0, cruce: 0, asentar: 0 }); });
  afterEach(() => { Object.assign(TIEMPOS_ENTRADA, ORIGINALES); sessionStorage.clear(); });

  it("arma el logo con la goma en lugar de la «o», cruza y avisa al entrar y al terminar", () => {
    vi.useFakeTimers();
    const alEntrar = vi.fn(), alTerminar = vi.fn();
    render(<Entrada alEntrar={alEntrar} alTerminar={alTerminar} />);
    expect(document.querySelectorAll("[class*=letra]")).toHaveLength(7); // FullRad: la «o» es la goma
    expect(document.querySelector("[class*=goma] circle")).not.toBeNull();
    expect(sessionStorage.getItem("fullroad-entrada-vista")).toBe("1");
    act(() => { vi.advanceTimersByTime(10); });
    expect(alEntrar).toHaveBeenCalledTimes(1);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(document.querySelector("mask circle")!.getAttribute("transform")).toMatch(/scale\(1\) translate/); // hueco abierto
  });

  it("con los tiempos reales: arma, abre la goma, cruza y avisa a mitad del cruce", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    Object.assign(TIEMPOS_ENTRADA, ORIGINALES);
    const alEntrar = vi.fn(), alTerminar = vi.fn();
    render(<Entrada alEntrar={alEntrar} alTerminar={alTerminar} />);
    act(() => { vi.advanceTimersByTime(ORIGINALES.armado + ORIGINALES.abrir + 50); });
    expect(alEntrar).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(ORIGINALES.cruce * 0.7); });
    expect(alEntrar).toHaveBeenCalledTimes(1);
    expect(alTerminar).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(ORIGINALES.cruce); });
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(alEntrar).toHaveBeenCalledTimes(1);
  });

  it("«Saltar intro» lleva directo a la web", async () => {
    const alEntrar = vi.fn(), alTerminar = vi.fn();
    Object.assign(TIEMPOS_ENTRADA, ORIGINALES);
    render(<Entrada alEntrar={alEntrar} alTerminar={alTerminar} />);
    await userEvent.click(screen.getByRole("button", { name: "Saltar intro" }));
    expect(alEntrar).toHaveBeenCalled();
    expect(alTerminar).toHaveBeenCalled();
  });

  it("en el landing tapa la web (inerte) la primera vez y luego desaparece", () => {
    vi.useFakeTimers();
    conMovimiento();
    HTMLElement.prototype.scrollTo = vi.fn(); // el carrusel de reseñas se mueve solo con movimiento activado
    montarSinSesion("/");
    expect(entrada()).not.toBeNull();
    expect(document.querySelector("main")!.hasAttribute("inert")).toBe(true);
    act(() => { vi.advanceTimersByTime(10); });
    expect(entrada()).toBeNull();
    expect(document.querySelector("main")!.hasAttribute("inert")).toBe(false);
  });

  it("no se repite en la misma pestaña", () => {
    conMovimiento();
    HTMLElement.prototype.scrollTo = vi.fn();
    sessionStorage.setItem("fullroad-entrada-vista", "1");
    montarSinSesion("/");
    expect(entrada()).toBeNull();
  });

  it("con «reducir movimiento» la web aparece directo", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    montarSinSesion("/");
    expect(entrada()).toBeNull();
  });
});
