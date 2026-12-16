import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { olvidarVistas } from "../lib/useAlVer";
import { Cifra, CifrasAnimadas, Odometro } from "./Odometro";

const rodillos = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>("[aria-hidden] > span[style]")];
const valores = (c: HTMLElement) => rodillos(c).map((r) => r.style.getPropertyValue("--d"));

beforeEach(() => {
  olvidarVistas();
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => { f(0); return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

describe("Odometro", () => {
  it("el texto real va una vez para lectores; los dígitos son rodillos y lo demás queda igual", () => {
    const { container } = render(<Odometro texto="RD$ 1,250.50" />);
    expect(screen.getByText("RD$ 1,250.50")).toBeTruthy();
    expect(rodillos(container)).toHaveLength(6);
    expect(container.querySelector("[aria-hidden]")!.textContent).toBe("RD$ ,.");
  });

  it("gira hasta cada dígito (segunda vuelta) y el último dígito arranca primero", () => {
    const { container } = render(<Odometro texto="73 %" retraso={100} />);
    expect(valores(container)).toEqual(["17", "13"]);
    expect(rodillos(container).map((r) => r.style.getPropertyValue("--retraso"))).toEqual(["190ms", "100ms"]);
  });

  it("no gira hasta que es visible", () => {
    const { container, rerender } = render(<Odometro texto="21" visible={false} />);
    expect(valores(container)).toEqual(["0", "0"]);
    rerender(<Odometro texto="21" visible />);
    expect(valores(container)).toEqual(["12", "11"]);
  });

  it("sin animar aparece ya en su valor", () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    const { container } = render(<Odometro texto="4" animar={false} />);
    expect(valores(container)).toEqual(["14"]);
  });

  it("Cifra solo anima la primera vez que se abre la pantalla", () => {
    const cuadro = vi.fn();
    vi.stubGlobal("requestAnimationFrame", cuadro);
    const panel = () => <CifrasAnimadas clave="panel"><Cifra texto="8" /></CifrasAnimadas>;
    const primera = render(panel());
    expect(valores(primera.container)).toEqual(["0"]);
    primera.unmount();
    const segunda = render(panel());
    expect(valores(segunda.container)).toEqual(["18"]);
  });

  it("al desmontar antes del cuadro cancela la animación", () => {
    const cancelar = vi.fn();
    vi.stubGlobal("requestAnimationFrame", () => 7);
    vi.stubGlobal("cancelAnimationFrame", cancelar);
    const { unmount } = render(<Odometro texto="5" />);
    act(() => unmount());
    expect(cancelar).toHaveBeenCalledWith(7);
  });
});
