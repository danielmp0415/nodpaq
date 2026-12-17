import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { simularApi } from "../../test/fetch";
import { montarSinSesion } from "../../test/montar";
import { hora, ventana } from "../../lib/formato";

vi.mock("../../componentes/MapaRuta", () => ({
  MapaRuta: ({ camion }: { camion?: { lat: number; lng: number } | null }) => <p>{camion ? `Camión en ${camion.lat},${camion.lng}` : "Sin camión"}</p>,
}));

const TOKEN = "a".repeat(43);
const seguimiento = (extra = {}) => ({
  codigo: "PED-0142", estado: "PROGRAMADO", empresa: "Distribuidora Caribe", horaEstimadaEntrega: "2026-12-18T15:30:00Z",
  entregadoEn: null, posicion: null, ventanaEntrega: null, ...extra,
});

describe("Seguimiento público", () => {
  it("muestra el pedido, quién lo envía, el estado y la hora estimada de entrega, sin mapa antes de salir", async () => {
    simularApi({ [`GET /publico/seguimiento/${TOKEN}`]: { cuerpo: seguimiento() } });
    montarSinSesion(`/seguimiento/${TOKEN}`);
    expect(await screen.findByRole("heading", { name: "Pedido PED-0142" })).toBeTruthy();
    expect(screen.getByText("Te lo envía Distribuidora Caribe")).toBeTruthy();
    expect(screen.getByText("PROGRAMADO")).toBeTruthy();
    expect(screen.getByText(hora("2026-12-18T15:30:00Z"))).toBeTruthy();
    expect(screen.queryByText(/Camión en/)).toBeNull();
  });

  it("con ventana de entrega la muestra", async () => {
    const ventanaEntrega = { inicio: "2026-12-18T16:00:00Z", fin: "2026-12-18T20:00:00Z" };
    simularApi({ [`GET /publico/seguimiento/${TOKEN}`]: { cuerpo: seguimiento({ ventanaEntrega }) } });
    montarSinSesion(`/seguimiento/${TOKEN}`);
    expect(await screen.findByText(ventana(ventanaEntrega))).toBeTruthy();
  });

  it("en tránsito muestra el mapa con el camión", async () => {
    simularApi({ [`GET /publico/seguimiento/${TOKEN}`]: { cuerpo: seguimiento({ estado: "EN_TRANSITO", posicion: { lat: 18.5, lng: -69.93, actualizada: "2026-12-18T14:00:00Z" } }) } });
    montarSinSesion(`/seguimiento/${TOKEN}`);
    expect(await screen.findByText("Camión en 18.5,-69.93")).toBeTruthy();
    expect(screen.getByText("EN TRÁNSITO")).toBeTruthy();
  });

  it("enlace vencido o inválido: lo dice", async () => {
    simularApi({ [`GET /publico/seguimiento/${TOKEN}`]: { status: 404, cuerpo: { error: "Este enlace de seguimiento no existe o ya venció" } } });
    montarSinSesion(`/seguimiento/${TOKEN}`);
    expect(await screen.findByText("Este enlace de seguimiento no existe o ya venció")).toBeTruthy();
  });
});
