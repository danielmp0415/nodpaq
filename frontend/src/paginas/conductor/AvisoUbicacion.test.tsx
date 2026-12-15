import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { cuerpos, simularApi } from "../../test/fetch";
import { AvisoUbicacion } from "./AvisoUbicacion";

type Exito = (p: { coords: { latitude: number; longitude: number } }) => void;
type Fallo = (e: { code: number; PERMISSION_DENIED: number }) => void;

// GPS falso: guarda los callbacks de watchPosition para simular lecturas y errores.
function gpsFalso() {
  const gps = { exito: undefined as Exito | undefined, fallo: undefined as Fallo | undefined, watchPosition: vi.fn(), clearWatch: vi.fn() };
  gps.watchPosition.mockImplementation((exito: Exito, fallo: Fallo) => { gps.exito = exito; gps.fallo = fallo; return 42; });
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { geolocation: gps }));
  return gps;
}
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const envios = (mock: ReturnType<typeof simularApi>) => cuerpos(mock, "/rutas/7/posicion");
const OK = { "PUT /rutas/7/posicion": { status: 204 } };

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("AvisoUbicacion (conductor)", () => {
  it("con la ruta en curso envía la última ubicación cada 10 s y lo avisa", async () => {
    const gps = gpsFalso();
    const mock = simularApi(OK);
    render(<AvisoUbicacion rutaId={7} enCurso />);
    expect(screen.getByRole("status").textContent).toMatch(/^Compartirás tu ubicación/);
    act(() => gps.exito?.({ coords: { latitude: 18.5, longitude: -69.9 } }));
    await pasar(9_999);
    expect(envios(mock)).toHaveLength(0);
    await pasar(1);
    expect(envios(mock)).toEqual([{ lat: 18.5, lng: -69.9 }]);
    act(() => gps.exito?.({ coords: { latitude: 18.6, longitude: -69.8 } }));
    await pasar(10_000);
    expect(envios(mock)).toEqual([{ lat: 18.5, lng: -69.9 }, { lat: 18.6, lng: -69.8 }]);
    expect(screen.getByRole("status").textContent).toMatch(/^Estás compartiendo tu ubicación/);
  });

  it("sin lectura todavía no envía nada", async () => {
    gpsFalso();
    const mock = simularApi(OK);
    render(<AvisoUbicacion rutaId={7} enCurso />);
    await pasar(30_000);
    expect(envios(mock)).toHaveLength(0);
  });

  it("se detiene al salir de la pantalla", async () => {
    const gps = gpsFalso();
    const mock = simularApi(OK);
    const { unmount } = render(<AvisoUbicacion rutaId={7} enCurso />);
    act(() => gps.exito?.({ coords: { latitude: 18.5, longitude: -69.9 } }));
    unmount();
    await pasar(30_000);
    expect(envios(mock)).toHaveLength(0);
    expect(gps.clearWatch).toHaveBeenCalledWith(42);
  });

  it("se detiene al terminar la ruta y quita el aviso", async () => {
    const gps = gpsFalso();
    const mock = simularApi(OK);
    const { rerender } = render(<AvisoUbicacion rutaId={7} enCurso />);
    act(() => gps.exito?.({ coords: { latitude: 18.5, longitude: -69.9 } }));
    await pasar(10_000);
    rerender(<AvisoUbicacion rutaId={7} enCurso={false} />);
    await pasar(30_000);
    expect(envios(mock)).toHaveLength(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("fuera de una ruta en curso no pide la ubicación", () => {
    const gps = gpsFalso();
    render(<AvisoUbicacion rutaId={7} enCurso={false} />);
    expect(gps.watchPosition).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sin permiso avisa y no bloquea nada", () => {
    const gps = gpsFalso();
    render(<AvisoUbicacion rutaId={7} enCurso />);
    act(() => gps.fallo?.({ code: 1, PERMISSION_DENIED: 1 }));
    expect(screen.getByRole("status").textContent).toMatch(/^No se comparte tu ubicación/);
  });

  it("un navegador sin geolocalización se trata como sin permiso", () => {
    vi.stubGlobal("navigator", {});
    render(<AvisoUbicacion rutaId={7} enCurso />);
    expect(screen.getByRole("status").textContent).toMatch(/^No se comparte tu ubicación/);
  });

  it("sin señal avisa y sigue intentando con la última lectura", async () => {
    const gps = gpsFalso();
    const mock = simularApi({ "PUT /rutas/7/posicion": { sinRed: true } });
    render(<AvisoUbicacion rutaId={7} enCurso />);
    act(() => gps.exito?.({ coords: { latitude: 18.5, longitude: -69.9 } }));
    await pasar(10_000);
    expect(screen.getByRole("status").textContent).toMatch(/^Sin señal/);
    await pasar(10_000);
    expect(envios(mock)).toHaveLength(2);
  });

  it("mantiene la pantalla encendida y la suelta al salir", async () => {
    const liberar = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release: liberar }));
    const gps = gpsFalso();
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { geolocation: gps, wakeLock: { request } }));
    const { unmount } = render(<AvisoUbicacion rutaId={7} enCurso />);
    await pasar(0);
    expect(request).toHaveBeenCalledWith("screen");
    unmount();
    expect(liberar).toHaveBeenCalled();
  });
});
