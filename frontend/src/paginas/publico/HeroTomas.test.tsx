import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HeroTomas } from "./HeroTomas";

const miniatura = (n: number) => screen.getByRole("button", { name: new RegExp(`^Foto ${n} de 3`) });
const barra = () => document.querySelector("[class*=avance]");
const activa = () => document.querySelector("figure[class*=activa]")!;

describe("HeroTomas", () => {
  it("empieza en la primera foto, con su descripción, y la barra amarilla marca el tiempo", () => {
    render(<HeroTomas />);
    expect(miniatura(1).getAttribute("aria-current")).toBe("true");
    expect(miniatura(2).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("img", { name: "Camión rojo de carga en una carretera bajo un cielo despejado" })).toBeTruthy();
    expect(screen.getByText("La carga, en camino")).toBeTruthy();
    expect(miniatura(1).contains(barra())).toBe(true);
    expect(activa().className).not.toMatch(/cortina/); // la primera no sube como cortina al cargar
  });

  it("al terminar la barra pasa a la siguiente foto con la cortina; la anterior queda debajo un momento", () => {
    vi.useFakeTimers();
    render(<HeroTomas />);
    fireEvent.animationEnd(barra()!);
    expect(miniatura(2).getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("Una sola ruta")).toBeTruthy();
    expect(activa().className).toMatch(/cortina/);
    expect(document.querySelector("figure[class*=saliente]")).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1300); });
    expect(document.querySelector("figure[class*=saliente]")).toBeNull();
  });

  it("después de la última vuelve a la primera", () => {
    render(<HeroTomas />);
    [1, 2, 3].forEach(() => fireEvent.animationEnd(barra()!));
    expect(miniatura(1).getAttribute("aria-current")).toBe("true");
  });

  it("las miniaturas llevan a su foto; tocar la actual no cambia nada", async () => {
    render(<HeroTomas />);
    await userEvent.click(miniatura(1));
    expect(document.querySelector("figure[class*=saliente]")).toBeNull();
    await userEvent.click(miniatura(3));
    expect(miniatura(3).getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("Varios clientes, un viaje")).toBeTruthy();
  });

  it("se puede pausar y reanudar", async () => {
    render(<HeroTomas />);
    await userEvent.click(screen.getByRole("button", { name: "Pausar el recorrido de fotos" }));
    expect(document.querySelector("[class*=tomas]")!.className).toMatch(/pausado/);
    await userEvent.click(screen.getByRole("button", { name: "Reanudar el recorrido de fotos" }));
    expect(document.querySelector("[class*=tomas]")!.className).not.toMatch(/pausado/);
  });

  it("no avanza solo mientras se ve la pantalla de entrada ni con «reducir movimiento»", () => {
    const { unmount } = render(<HeroTomas fase="carga" />);
    expect(barra()).toBeNull();
    unmount();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<HeroTomas />);
    expect(barra()).toBeNull();
  });
});
