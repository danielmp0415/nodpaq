import { describe, expect, it, vi } from "vitest";
import { googleFalso, mapaFalso } from "../test/googleFalso";
import { paradasFalsas } from "../test/pedido";
import { dibujarRuta, encuadrar } from "./dibujarRuta";

describe("dibujarRuta: marcadores y detalle", () => {
  it("crea un marcador por parada y una línea en orden", () => {
    const { g, creados } = googleFalso();
    dibujarRuta(g, mapaFalso(g), paradasFalsas);
    expect(creados.marcadores).toHaveLength(4);
    expect(creados.lineas[0].opciones).toMatchObject({ path: paradasFalsas.map(({ lat, lng }) => ({ lat, lng })), strokeColor: "#0d7482", strokeWeight: 4 });
  });

  it("click en marcador abre el detalle como texto, sin interpretar HTML", () => {
    const { g, creados } = googleFalso();
    dibujarRuta(g, mapaFalso(g), [{ ...paradasFalsas[0], direccion: "<b>Nave 3</b>" }, paradasFalsas[1]]);
    creados.marcadores[0].dispatchEvent(new Event("gmp-click"));
    const contenido = creados.info[0].contenido as HTMLElement;
    expect(contenido.textContent).toContain("<b>Nave 3</b>");
    expect(contenido.querySelector("b")).toBeNull();
    expect(creados.info[0].open).toHaveBeenCalledWith({ map: creados.mapas[0], anchor: creados.marcadores[0] });
  });

  it("la parada actual sale más grande y las hechas atenuadas", () => {
    const { g, creados } = googleFalso();
    dibujarRuta(g, mapaFalso(g), paradasFalsas.map((p, i) => ({ ...p, completadaEn: i === 0 ? "x" : null })));
    expect(creados.pines[1].opciones).toMatchObject({ scale: 1.4 });
    expect(creados.pines[2].opciones).not.toHaveProperty("scale");
    expect(creados.pines[0].style.opacity).toBe("0.45");
  });
});

describe("encuadrar y limpieza", () => {
  it("una sola parada centra con zoom 14 en vez de fitBounds", () => {
    const { g, creados } = googleFalso();
    encuadrar(mapaFalso(g), [paradasFalsas[0]]);
    expect(creados.mapas[0].setCenter).toHaveBeenCalledWith({ lat: 18.4, lng: -70.1 });
    expect(creados.mapas[0].setZoom).toHaveBeenCalledWith(14);
    expect(creados.mapas[0].fitBounds).not.toHaveBeenCalled();
  });

  it("varias paradas usan fitBounds con los extremos", () => {
    const { g, creados } = googleFalso();
    encuadrar(mapaFalso(g), paradasFalsas);
    expect(creados.mapas[0].fitBounds).toHaveBeenCalledWith({ north: 18.5, south: 18.4, east: -69.67, west: -70.1 });
  });

  it("sin paradas no encuadra", () => {
    const { g, creados } = googleFalso();
    encuadrar(mapaFalso(g), []);
    expect(creados.mapas[0].fitBounds).not.toHaveBeenCalled();
    expect(creados.mapas[0].setZoom).not.toHaveBeenCalled();
  });

  it("la limpieza quita marcadores, línea e info window", () => {
    const { g, creados } = googleFalso();
    const limpiar = dibujarRuta(g, mapaFalso(g), paradasFalsas);
    limpiar();
    expect(creados.marcadores.every((m) => m.map === null)).toBe(true);
    expect(creados.lineas[0].setMap).toHaveBeenCalledWith(null);
    expect(creados.info[0].close).toHaveBeenCalled();
  });
});

describe("recorrido por calles", () => {
  it("pide la ruta en orden y reemplaza la recta por el camino de Google", async () => {
    const { g, creados, computeRoutes } = googleFalso();
    computeRoutes.mockResolvedValue({ routes: [{ path: [{ lat: 1, lng: 2, altitude: 0 }, { lat: 3, lng: 4, altitude: 0 }] }] });
    dibujarRuta(g, mapaFalso(g), paradasFalsas);
    const p = paradasFalsas.map(({ lat, lng }) => ({ location: { lat, lng } }));
    expect(computeRoutes).toHaveBeenCalledWith({
      origin: p[0], destination: p[3], intermediates: p.slice(1, 3), travelMode: "DRIVING", fields: ["path"],
    });
    await vi.waitFor(() => expect(creados.lineas[0].setPath).toHaveBeenCalledWith([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]));
  });

  it("si Google falla o no devuelve ruta, queda la recta", async () => {
    const { g, creados, computeRoutes } = googleFalso();
    dibujarRuta(g, mapaFalso(g), paradasFalsas);
    computeRoutes.mockResolvedValueOnce({ routes: [] });
    dibujarRuta(g, mapaFalso(g), paradasFalsas);
    await vi.waitFor(() => expect(computeRoutes).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 0));
    expect(creados.lineas.every((l) => l.setPath.mock.calls.length === 0)).toBe(true);
  });

  it("con una sola parada no pide ruta", () => {
    const { g, computeRoutes } = googleFalso();
    dibujarRuta(g, mapaFalso(g), [paradasFalsas[0]]);
    expect(computeRoutes).not.toHaveBeenCalled();
  });
});
