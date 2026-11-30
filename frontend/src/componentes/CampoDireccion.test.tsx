import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Punto } from "../api/tipos";
import { cargarGoogle } from "../lib/google";
import { CampoDireccion } from "./CampoDireccion";

vi.mock("../lib/google", () => ({ cargarGoogle: vi.fn(() => Promise.resolve(null)) }));

function Prueba({ alCambiar }: { alCambiar: (p: Punto | null) => void }) {
  const [valor, setValor] = useState<Punto | null>(null);
  return <CampoDireccion etiqueta="Destino" valor={valor} alCambiar={(p) => { setValor(p); alCambiar(p); }} />;
}

class AutocompletadoFalso extends HTMLElement {
  constructor(public opciones: unknown) { super(); }
}
customElements.define("autocompletado-falso", AutocompletadoFalso);

const lugar = {
  formattedAddress: "Av. Duarte 10, Santo Domingo",
  location: { lat: () => 18.5, lng: () => -69.9 },
  addressComponents: [{ types: ["administrative_area_level_1"], longText: "Santo Domingo" }],
  fetchFields: () => Promise.resolve(),
};

describe("CampoDireccion", () => {
  it("sin clave de Google, CampoDireccion ofrece las zonas de demo", async () => {
    const alCambiar = vi.fn();
    render(<Prueba alCambiar={alCambiar} />);
    const select = await screen.findByLabelText("Destino");
    expect(screen.getAllByRole("option")).toHaveLength(9); // 8 zonas + "Elige una zona"
    await userEvent.selectOptions(select, "Parque Industrial de Haina, San Cristóbal");
    expect(alCambiar).toHaveBeenLastCalledWith(expect.objectContaining({ provincia: "San Cristóbal", lat: expect.any(Number) as number }));
  });

  it("con Google usa PlaceAutocompleteElement y devuelve dirección, provincia y coordenadas", async () => {
    vi.stubGlobal("google", {});
    const g = { maps: { places: { PlaceAutocompleteElement: AutocompletadoFalso } } } as unknown as typeof google;
    vi.mocked(cargarGoogle).mockResolvedValueOnce(g);
    const alCambiar = vi.fn();
    const { container } = render(<Prueba alCambiar={alCambiar} />);
    await waitFor(() => expect(container.querySelector("autocompletado-falso")).not.toBeNull());
    const el = container.querySelector("autocompletado-falso") as AutocompletadoFalso;
    expect(el.opciones).toEqual({ includedRegionCodes: ["do"] });
    el.dispatchEvent(Object.assign(new Event("gmp-select"), { placePrediction: { toPlace: () => lugar } }));
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith({ direccion: "Av. Duarte 10, Santo Domingo", provincia: "Santo Domingo", lat: 18.5, lng: -69.9 }));
    expect(await screen.findByText("Av. Duarte 10, Santo Domingo")).toBeTruthy();
    expect(container.querySelector("autocompletado-falso")).toBeNull(); // elegida: se muestra la dirección, no el buscador
    await userEvent.click(screen.getByRole("button", { name: "Cambiar destino" }));
    expect(container.querySelector("autocompletado-falso")).not.toBeNull();
  });

  it("un lugar sin coordenadas o sin dirección no cambia el valor y pide elegir otro", async () => {
    vi.stubGlobal("google", {});
    const g = { maps: { places: { PlaceAutocompleteElement: AutocompletadoFalso } } } as unknown as typeof google;
    vi.mocked(cargarGoogle).mockResolvedValueOnce(g);
    const alCambiar = vi.fn();
    const { container } = render(<Prueba alCambiar={alCambiar} />);
    await waitFor(() => expect(container.querySelector("autocompletado-falso")).not.toBeNull());
    const el = container.querySelector("autocompletado-falso") as AutocompletadoFalso;
    for (const incompleto of [{ ...lugar, location: null }, { ...lugar, formattedAddress: null }]) {
      el.dispatchEvent(Object.assign(new Event("gmp-select"), { placePrediction: { toPlace: () => incompleto } }));
    }
    expect(await screen.findByText("No se pudo obtener la dirección, intenta de nuevo")).toBeTruthy();
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it("si Places falla al buscar avisa y ofrece las zonas de demo", async () => {
    vi.stubGlobal("google", {});
    const g = { maps: { places: { PlaceAutocompleteElement: AutocompletadoFalso } } } as unknown as typeof google;
    vi.mocked(cargarGoogle).mockResolvedValueOnce(g);
    const { container } = render(<Prueba alCambiar={vi.fn()} />);
    await waitFor(() => expect(container.querySelector("autocompletado-falso")).not.toBeNull());
    container.querySelector("autocompletado-falso")?.dispatchEvent(new Event("gmp-error"));
    expect(await screen.findByText(/No se pudo buscar direcciones con Google/)).toBeTruthy();
    expect(screen.getByLabelText("Destino").tagName).toBe("SELECT");
  });

  it("si Google no carga avisa y ofrece las zonas de demo", async () => {
    vi.mocked(cargarGoogle).mockRejectedValueOnce(new Error("red"));
    render(<Prueba alCambiar={vi.fn()} />);
    expect(await screen.findByText(/No se pudo cargar Google Maps/)).toBeTruthy();
    expect(screen.getByLabelText("Destino").tagName).toBe("SELECT");
  });
});
