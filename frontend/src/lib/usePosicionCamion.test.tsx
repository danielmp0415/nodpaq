import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { PosicionCamion } from "../api/seguimiento";
import { textoUbicacion } from "./ubicacionCamion";
import { usePosicionCamion } from "./usePosicionCamion";

const POS: PosicionCamion = { lat: 18.5, lng: -69.9, actualizada: "2026-12-14T12:00:00.000Z" };
const cargar = vi.fn<() => Promise<PosicionCamion | null>>();

function Sonda({ activa = true }: { activa?: boolean }) {
  const p = usePosicionCamion(cargar, activa);
  return <p>{p ? `${p.lat},${p.lng}` : "sin posición"}</p>;
}

let oculta = false;
const cambiarVisibilidad = (valor: boolean) => act(() => {
  oculta = valor;
  document.dispatchEvent(new Event("visibilitychange"));
});
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  oculta = false;
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (oculta ? "hidden" : "visible"));
  cargar.mockReset().mockResolvedValue(POS);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("usePosicionCamion (cliente, transportista y plataforma)", () => {
  it("consulta al abrir y luego cada 10 s", async () => {
    render(<Sonda />);
    await pasar(0);
    expect(screen.getByText("18.5,-69.9")).toBeTruthy();
    expect(cargar).toHaveBeenCalledTimes(1);
    await pasar(10_000);
    await pasar(10_000);
    expect(cargar).toHaveBeenCalledTimes(3);
  });

  it("con la pestaña oculta deja de consultar y al volver consulta enseguida", async () => {
    render(<Sonda />);
    await pasar(0);
    cambiarVisibilidad(true);
    await pasar(60_000);
    expect(cargar).toHaveBeenCalledTimes(1);
    cambiarVisibilidad(false);
    await pasar(0);
    expect(cargar).toHaveBeenCalledTimes(2);
    await pasar(10_000);
    expect(cargar).toHaveBeenCalledTimes(3);
  });

  it("inactiva no consulta; al desmontar se detiene", async () => {
    const { unmount } = render(<Sonda activa={false} />);
    await pasar(30_000);
    expect(cargar).not.toHaveBeenCalled();
    expect(screen.getByText("sin posición")).toBeTruthy();
    unmount();
    render(<Sonda />).unmount();
    await pasar(30_000);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it("si una consulta falla se queda con la última conocida", async () => {
    render(<Sonda />);
    await pasar(0);
    cargar.mockRejectedValue(new Error("sin red"));
    await pasar(10_000);
    expect(screen.getByText("18.5,-69.9")).toBeTruthy();
  });
});

describe("textoUbicacion", () => {
  const ahora = Date.parse(POS.actualizada);
  it.each([
    [null, 0, "Ubicación del camión: aún no disponible"],
    [POS, 8_000, "Camión: última ubicación hace 8 s"],
    [POS, 90_000, "Camión: última ubicación hace 1 min"],
    [POS, 5 * 60_000, "Camión: última ubicación hace 5 min · puede haber cambiado"],
    [POS, 2 * 3600_000, "Camión: última ubicación hace 2 h · puede haber cambiado"],
    [POS, -3_000, "Camión: última ubicación hace 0 s"], // reloj del teléfono adelantado
  ])("%o a +%i ms → %s", (p, ms, texto) => {
    expect(textoUbicacion(p, ahora + ms)).toBe(texto);
  });
});
