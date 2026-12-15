import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
const montarListo = async (paradas = paradasFalsas) => {
  const vista = render(<MapaRuta paradas={paradas} />);
  await screen.findByRole("button", { name: "Pantalla completa" });
  return vista;
};

beforeEach(() => vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "K"));
afterEach(() => { vi.unstubAllEnvs(); cargar.mockReset(); });

describe("MapaRuta: carga", () => {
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

  it("con Google crea el mapa cooperativo con el map ID de demo y lo encuadra", async () => {
    const creados = conGoogle();
    await montarListo();
    expect(creados.mapas[0].opciones).toMatchObject({ mapId: "DEMO_MAP_ID", gestureHandling: "cooperative", fullscreenControl: false });
    // Los marcadores se dibujan en un efecto posterior al botón: esperarlos (con la máquina cargada llegan tarde).
    await waitFor(() => expect(creados.marcadores).toHaveLength(4));
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledTimes(1);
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

describe("MapaRuta: camión", () => {
  it("pone el camión en su última ubicación, lo mueve y lo quita sin redibujar la ruta", async () => {
    const creados = conGoogle();
    const { rerender } = await montarListo();
    await waitFor(() => expect(creados.marcadores).toHaveLength(4));
    rerender(<MapaRuta paradas={paradasFalsas} camion={{ lat: 18.5, lng: -69.9 }} />);
    expect(creados.marcadores).toHaveLength(5);
    const camion = creados.marcadores[4];
    expect(camion.opciones).toMatchObject({ position: { lat: 18.5, lng: -69.9 }, title: "Camión: última ubicación conocida" });
    rerender(<MapaRuta paradas={paradasFalsas} camion={{ lat: 18.6, lng: -69.8 }} />);
    expect(camion.map).toBeNull();
    expect(creados.marcadores[5].opciones).toMatchObject({ position: { lat: 18.6, lng: -69.8 } });
    rerender(<MapaRuta paradas={paradasFalsas} camion={null} />);
    expect(creados.marcadores[5].map).toBeNull();
    expect(creados.marcadores.slice(0, 4).every((m) => m.map !== null)).toBe(true);
  });
});

describe("MapaRuta: interacción", () => {
  it("al cambiar las paradas redibuja sin crear otro mapa ni duplicar marcadores", async () => {
    const creados = conGoogle();
    const { rerender } = await montarListo();
    rerender(<MapaRuta paradas={paradasFalsas.slice(0, 3)} />);
    expect(creados.mapas).toHaveLength(1);
    await waitFor(() => expect(creados.marcadores.filter((m) => m.map !== null)).toHaveLength(3));
  });

  it("pantalla completa: un dedo mueve el mapa, reencuadra sin recrear marcadores y Esc sale", async () => {
    const creados = conGoogle();
    await montarListo();
    fireEvent.click(screen.getByRole("button", { name: "Pantalla completa" }));
    const region = screen.getByRole("region", { name: "Mapa de la ruta" });
    expect(region.className).toMatch(/completo/);
    expect(screen.getByRole("button", { name: "Salir de pantalla completa" }).getAttribute("aria-pressed")).toBe("true");
    expect(creados.mapas[0].setOptions).toHaveBeenLastCalledWith({ gestureHandling: "greedy" });
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledTimes(2);
    expect(creados.marcadores).toHaveLength(4); // no se recrearon
    fireEvent.keyDown(document, { key: "Escape" });
    expect(region.className).not.toMatch(/completo/);
    expect(creados.mapas[0].setOptions).toHaveBeenLastCalledWith({ gestureHandling: "cooperative" });
  });
});
