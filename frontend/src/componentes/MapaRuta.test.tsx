import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { cargarGoogle } from "../lib/google";
import { googleFalso } from "../test/googleFalso";
import { paradasFalsas } from "../test/pedido";
import { MapaRuta } from "./MapaRuta";

vi.mock("../lib/google", () => ({ cargarGoogle: vi.fn() }));
const cargar = vi.mocked(cargarGoogle);

const conGoogle = () => {
  const falso = googleFalso();
  cargar.mockResolvedValue(falso.g);
  return falso.creados;
};

describe("MapaRuta: carga", () => {
  beforeEach(() => vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "K"));
  afterEach(() => { vi.unstubAllEnvs(); cargar.mockReset(); });

  it("sin clave avisa y no carga Google", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    render(<MapaRuta paradas={paradasFalsas} />);
    expect(screen.getByText("Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY")).toBeTruthy();
    expect(cargar).not.toHaveBeenCalled();
  });

  it("si Google no carga muestra el aviso", async () => {
    cargar.mockRejectedValue(new Error("red"));
    render(<MapaRuta paradas={paradasFalsas} />);
    expect(await screen.findByText("Mapa no disponible: no se pudo cargar el mapa")).toBeTruthy();
  });

  it("con Google crea el mapa cooperativo con el map ID de demo", async () => {
    const creados = conGoogle();
    render(<MapaRuta paradas={paradasFalsas} />);
    await screen.findByRole("button", { name: "Pantalla completa" });
    expect(creados.mapas[0].opciones).toMatchObject({ mapId: "DEMO_MAP_ID", gestureHandling: "cooperative", fullscreenControl: false });
    expect(creados.marcadores).toHaveLength(4);
  });

  it("si se desmonta antes de que cargue Google no crea el mapa", async () => {
    const { g, creados } = googleFalso();
    let resolver: (v: typeof google) => void = () => undefined;
    cargar.mockReturnValue(new Promise((r) => { resolver = r; }));
    const { unmount } = render(<MapaRuta paradas={paradasFalsas} />);
    unmount();
    await act(async () => { resolver(g); await Promise.resolve(); });
    expect(creados.mapas).toHaveLength(0);
  });
});

describe("MapaRuta: interacción", () => {
  beforeEach(() => vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "K"));
  afterEach(() => { vi.unstubAllEnvs(); cargar.mockReset(); });

  it("al cambiar las paradas redibuja sin crear otro mapa ni duplicar marcadores", async () => {
    const creados = conGoogle();
    const { rerender } = render(<MapaRuta paradas={paradasFalsas} />);
    await screen.findByRole("button", { name: "Pantalla completa" });
    rerender(<MapaRuta paradas={paradasFalsas.slice(0, 3)} />);
    expect(creados.mapas).toHaveLength(1);
    expect(creados.marcadores.filter((m) => m.map !== null)).toHaveLength(3);
  });

  it("pantalla completa se activa con el botón y se sale con Esc", async () => {
    const creados = conGoogle();
    render(<MapaRuta paradas={paradasFalsas} />);
    fireEvent.click(await screen.findByRole("button", { name: "Pantalla completa" }));
    const region = screen.getByRole("region", { name: "Mapa de la ruta" });
    expect(region.className).toMatch(/completo/);
    expect(screen.getByRole("button", { name: "Salir de pantalla completa" }).getAttribute("aria-pressed")).toBe("true");
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledTimes(2);
    expect(creados.mapas[0].setOptions).toHaveBeenLastCalledWith({ gestureHandling: "greedy" }); // un dedo mueve el mapa
    fireEvent.keyDown(document, { key: "Escape" });
    expect(region.className).not.toMatch(/completo/);
    expect(creados.mapas[0].setOptions).toHaveBeenLastCalledWith({ gestureHandling: "cooperative" });
  });
});

describe("MapaRuta: renders de la página", () => {
  beforeEach(() => vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "K"));
  afterEach(() => { vi.unstubAllEnvs(); cargar.mockReset(); });

  it("un arreglo nuevo con las mismas paradas no redibuja (no pierde el zoom del usuario)", async () => {
    const creados = conGoogle();
    const { rerender } = render(<MapaRuta paradas={paradasFalsas} />);
    await screen.findByRole("button", { name: "Pantalla completa" });
    rerender(<MapaRuta paradas={paradasFalsas.map((p) => ({ ...p }))} />);
    expect(creados.marcadores).toHaveLength(4);
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledTimes(1);
  });
});
