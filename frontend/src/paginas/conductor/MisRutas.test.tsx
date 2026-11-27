import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { montarConApi } from "../../test/montar";
import { dia, paradaFalsa, rutaFalsa } from "../../test/ruta";

describe("Mis rutas", () => {
  it("separa hoy, próximas y completadas de los últimos 7 días", async () => {
    const hoy = rutaFalsa(26, { progreso: { hechas: 2, total: 4 }, paradas: [
      paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }),
      paradaFalsa(1, ["RECOGIDA", 142], { completadaEn: "2026-11-12T12:40:00Z", direccion: "Los Alcarrizos, SD" }),
      paradaFalsa(2, ["ENTREGA", 142], { direccion: "Villa Mella, SDN" }), paradaFalsa(3, ["ENTREGA", 140]),
    ] });
    const proxima = rutaFalsa(27, { estadoOperativo: "PROGRAMADA", fechaRecogida: dia(2), placa: "L-111", paradas: [
      paradaFalsa(0, ["RECOGIDA", 150], { direccion: "Herrera, SD" }), paradaFalsa(1, ["ENTREGA", 150], { direccion: "Santiago, Santiago" }),
    ] });
    const hecha = rutaFalsa(20, { estadoOperativo: "COMPLETADA", fechaRecogida: dia(-3), paradas: [
      paradaFalsa(0, ["RECOGIDA", 130], { completadaEn: "x" }), paradaFalsa(1, ["ENTREGA", 130], { completadaEn: "x" }), paradaFalsa(2, ["ENTREGA", 131], { completadaEn: null }),
    ] });
    const vieja = rutaFalsa(10, { estadoOperativo: "COMPLETADA", fechaRecogida: dia(-20) });
    montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas", api: { "GET /rutas": { cuerpo: [vieja, hecha, hoy, proxima] } } });

    const secHoy = await screen.findByRole("region", { name: "Ruta de hoy" });
    expect(within(secHoy).getByRole("heading", { level: 2, name: "Ruta de hoy" })).toBeTruthy();
    expect(within(secHoy).getByText("Hoy · Ruta R-0026")).toBeTruthy();
    expect(within(secHoy).getByText("2 de 4 paradas hechas · próxima: Empresa 142, 09:30")).toBeTruthy();
    expect(within(secHoy).getByRole("link", { name: "Continuar ruta" }).getAttribute("href")).toBe("/conductor");
    expect(within(secHoy).queryByRole("link", { name: "Ver paradas" })).toBeNull();

    const secProx = screen.getByRole("region", { name: "Próximas" });
    expect(within(secProx).getByText("L-111")).toBeTruthy();
    expect(within(secProx).getByText("Herrera → Santiago")).toBeTruthy();
    expect(within(secProx).getByText("2 · 74 km")).toBeTruthy();

    const secHechas = screen.getByRole("region", { name: "Completadas" });
    expect(within(secHechas).getByText("R-0020")).toBeTruthy();
    expect(within(secHechas).getByText("1 de 2")).toBeTruthy();
    expect(within(secHechas).getByText("COMPLETADA")).toBeTruthy();
    expect(screen.queryByText("R-0010")).toBeNull();
    expect(screen.queryByText(/RD\$/)).toBeNull();
  });

  it("sin rutas muestra los tres bloques vacíos", async () => {
    montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas", api: { "GET /rutas": { cuerpo: [] } } });
    expect(await screen.findByText("No tienes rutas para hoy")).toBeTruthy();
    expect(screen.getByText("No hay rutas próximas")).toBeTruthy();
    expect(screen.getByText("No hay rutas completadas en los últimos 7 días")).toBeTruthy();
  });
});
