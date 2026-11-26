import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ParadaPlan } from "../api/tipos";
import { paradasFalsas } from "../test/pedido";
import { MapaRuta, urlMapaEstatico } from "./MapaRuta";

const paradas = paradasFalsas;

describe("MapaRuta", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("urlMapaEstatico pone las paradas en orden con colores propio/ajeno", () => {
    const url = new URL(urlMapaEstatico(paradas, "K"));
    expect(url.origin + url.pathname).toBe("https://maps.googleapis.com/maps/api/staticmap");
    expect(url.searchParams.get("key")).toBe("K");
    expect(url.searchParams.get("size")).toBe("640x400");
    expect(url.searchParams.getAll("markers")[0]).toBe("color:0xffab1a|label:1|18.4,-70.1");
    expect(url.searchParams.getAll("markers")[1]).toBe("color:0x09535d|label:2|18.47,-69.9");
    expect(url.searchParams.get("path")).toMatch(/^color:0x0d7482ff\|weight:4\|18\.4,-70\.1\|/);
  });

  it("con más de 9 paradas las etiquetas siguen con letras", () => {
    const muchas: ParadaPlan[] = Array.from({ length: 11 }, (_, i) => ({ ...paradas[0], orden: i }));
    const etiquetas = new URL(urlMapaEstatico(muchas, "K")).searchParams.getAll("markers").map((m) => m.split("|")[1]);
    expect(etiquetas.slice(8)).toEqual(["label:9", "label:A", "label:B"]);
  });

  it("sin clave avisa que falta VITE_GOOGLE_MAPS_API_KEY", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    render(<MapaRuta paradas={paradas} />);
    expect(screen.getByText("Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY")).toBeTruthy();
  });

  it("con clave muestra la imagen del mapa", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "K");
    render(<MapaRuta paradas={paradas} />);
    expect(screen.getByRole("img", { name: "Mapa de la ruta" }).getAttribute("src")).toContain("key=K");
  });

  it("si la imagen falla (clave inválida) muestra el aviso en lugar de una imagen rota", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "MALA");
    render(<MapaRuta paradas={paradas} />);
    fireEvent.error(screen.getByRole("img", { name: "Mapa de la ruta" }));
    expect(screen.getByText("Mapa no disponible: no se pudo cargar la imagen")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
