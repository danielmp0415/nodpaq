import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { simularObservador } from "../../test/observador";
import { Problema } from "./Problema";

describe("Problema", () => {
  it("el título se lee completo y las cifras están para lectores de pantalla", () => {
    render(<Problema />);
    expect(screen.getByRole("heading", { name: "Pagas el flete completo aunque el camión viaje medio vacío." })).toBeTruthy();
    ["100 %", "73 %", "21 años", "3.14 %"].forEach((c) => expect(screen.getByText(c)).toBeTruthy());
  });

  it("anima una sola vez, al entrar en pantalla", () => {
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => { f(0); return 1; });
    const { mostrar } = simularObservador();
    const { container } = render(<Problema />);
    const seccion = container.querySelector("section")!;
    const primerRodillo = () => container.querySelector<HTMLElement>("dt [aria-hidden] > span[style]")!.style.getPropertyValue("--d");
    expect(seccion.className).not.toMatch(/visto/);
    expect(primerRodillo()).toBe("0");
    act(() => mostrar(seccion));
    expect(seccion.className).toMatch(/visto/);
    expect(primerRodillo()).toBe("11");
  });
});
