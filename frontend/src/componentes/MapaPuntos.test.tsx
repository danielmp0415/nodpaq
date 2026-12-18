import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { Punto } from "../api/tipos";
import { cargarGoogle } from "../lib/google";
import { googleFalso } from "../test/googleFalso";
import { MapaPuntos } from "./MapaPuntos";

vi.mock("../lib/google", () => ({ cargarGoogle: vi.fn() }));
const cargar = vi.mocked(cargarGoogle);
afterEach(() => cargar.mockReset());

const origen: Punto = { direccion: "Av. Duarte 10", provincia: "Santo Domingo", lat: 18.5, lng: -69.9 };
const destino: Punto = { direccion: "Calle 1, Santiago", provincia: "Santiago", lat: 19.4, lng: -70.7 };

describe("MapaPuntos", () => {
  it("pone un pin arrastrable por punto y al soltarlo corrige solo las coordenadas", async () => {
    const { g, creados } = googleFalso();
    cargar.mockResolvedValue(g);
    const alMover = vi.fn();
    render(<MapaPuntos ayuda="Arrastra el pin" puntos={[{ texto: "A", punto: origen, alMover }, { texto: "B", punto: destino, alMover: vi.fn() }]} />);
    await waitFor(() => expect(creados.marcadores).toHaveLength(2));
    expect(creados.marcadores[0].opciones).toMatchObject({ gmpDraggable: true, position: { lat: 18.5, lng: -69.9 } });
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledOnce();
    expect(screen.getByText("Arrastra el pin")).toBeTruthy();
    act(() => creados.marcadores[0].oyentes.dragend({ latLng: { lat: () => 18.51, lng: () => -69.91 } }));
    expect(alMover).toHaveBeenCalledWith({ ...origen, lat: 18.51, lng: -69.91 });
  });

  it("arrastrar un pin no reencuadra el mapa; elegir otra dirección sí", async () => {
    const { g, creados } = googleFalso();
    cargar.mockResolvedValue(g);
    const puntos = (p: Punto) => [{ texto: "A", punto: p, alMover: vi.fn() }];
    const { rerender } = render(<MapaPuntos ayuda="Arrastra el pin" puntos={puntos(origen)} />);
    await waitFor(() => expect(creados.mapas[0]?.setCenter).toHaveBeenCalledOnce());
    rerender(<MapaPuntos ayuda="Arrastra el pin" puntos={puntos({ ...origen, lat: 18.6 })} />);
    expect(creados.mapas[0].setCenter).toHaveBeenCalledOnce();
    expect(creados.marcadores.filter((m) => m.map)).toHaveLength(1);
    rerender(<MapaPuntos ayuda="Arrastra el pin" puntos={puntos(destino)} />);
    expect(creados.mapas[0].setCenter).toHaveBeenCalledTimes(2);
  });

  it("sin puntos muestra el país entero y sin pines; al elegir una dirección hace zoom a ella", async () => {
    const { g, creados } = googleFalso();
    cargar.mockResolvedValue(g);
    const { rerender } = render(<MapaPuntos ayuda="Busca la dirección" puntos={[]} />);
    await waitFor(() => expect(creados.mapas[0]?.setCenter).toHaveBeenCalledWith({ lat: 18.8, lng: -70.2 }));
    expect(creados.mapas[0].setZoom).toHaveBeenCalledWith(7);
    expect(creados.marcadores).toHaveLength(0);
    rerender(<MapaPuntos ayuda="Arrastra el pin" puntos={[{ texto: "A", punto: origen, alMover: vi.fn() }]} />);
    expect(creados.mapas[0].setZoom).toHaveBeenLastCalledWith(14);
    expect(creados.marcadores).toHaveLength(1);
  });

  it("mientras Google carga ya ocupa su lugar con el mapa y la ayuda (la pantalla no salta)", () => {
    cargar.mockReturnValue(new Promise(() => undefined));
    render(<MapaPuntos ayuda="Arrastra el pin" puntos={[]} />);
    expect(screen.getByRole("region", { name: "Mapa de origen y destino" })).toBeTruthy();
    expect(screen.getByText("Arrastra el pin")).toBeTruthy();
  });

  it("si Google no carga no muestra nada", async () => {
    cargar.mockResolvedValue(null);
    const { container } = render(<MapaPuntos ayuda="Arrastra el pin" puntos={[{ texto: "A", punto: origen, alMover: vi.fn() }]} />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByText("Arrastra el pin")).toBeNull(); // sin mapa no hay pines que arrastrar
  });
});
