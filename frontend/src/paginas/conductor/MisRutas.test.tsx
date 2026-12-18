import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { screen, within } from "@testing-library/react";
import { montarConApi } from "../../test/montar";
import { dia, paradaFalsa, rutaFalsa } from "../../test/ruta";

describe("Mis rutas", () => {
  it("junto a la ruta de hoy muestra toda ruta anterior sin completar", async () => {
    const ayer = rutaFalsa(25, { estadoOperativo: "PROGRAMADA", fechaRecogida: dia(-1), atrasada: true });
    montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas", api: { "GET /rutas": { cuerpo: [ayer, rutaFalsa(26)] } } });
    const secHoy = await screen.findByRole("region", { name: "Ruta de hoy" });
    expect(within(secHoy).getByText("Sin completar · Ruta R-0025")).toBeTruthy();
    expect(within(secHoy).getByText("ATRASADA")).toBeTruthy();
    expect(within(secHoy).getByText("Hoy · Ruta R-0026")).toBeTruthy();
  });

  it("separa hoy, próximas y todo el historial de completadas, la más reciente primero", async () => {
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
    expect(within(secProx).getByRole("table", { name: "Rutas próximas" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    expect(within(secProx).getByText("L-111")).toBeTruthy();
    expect(within(secProx).getByText("Herrera → Santiago")).toBeTruthy();
    expect(within(secProx).getByText("2 · 74 km")).toBeTruthy();

    const secHechas = screen.getByRole("region", { name: "Completadas" });
    expect(within(secHechas).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["R-0020", "/conductor/rutas/20"], ["R-0010", "/conductor/rutas/10"],
    ]);
    expect(within(secHechas).getByText("1 de 2")).toBeTruthy();
    expect(within(secHechas).getAllByText("COMPLETADA")).toHaveLength(2);
    expect(screen.queryByText(/RD\$/)).toBeNull();
  });

  it("sin rutas muestra los tres bloques vacíos", async () => {
    montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas", api: { "GET /rutas": { cuerpo: [] } } });
    expect(await screen.findByText("No tienes rutas para hoy")).toBeTruthy();
    expect(screen.getByText("No hay rutas próximas")).toBeTruthy();
    expect(screen.getByText("Todavía no has completado rutas")).toBeTruthy();
  });

  it("abre una ruta completada: paradas con hora real y quién recibió, sin costos, y vuelve a Mis rutas", async () => {
    const hecha = rutaFalsa(20, { estadoOperativo: "COMPLETADA", fechaRecogida: dia(-30), progreso: { hechas: 2, total: 2 }, paradas: [
      paradaFalsa(0, ["RECOGIDA", 130], { completadaEn: "2026-10-30T13:10:00Z" }),
      paradaFalsa(1, ["ENTREGA", 130], { completadaEn: "2026-10-30T15:45:00Z", recibidoPor: "María Rosario" }),
    ] });
    const { router } = montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas", api: { "GET /rutas": { cuerpo: [hecha] } } });
    await userEvent.click(await screen.findByRole("link", { name: "R-0020" }));
    expect(router.state.location.pathname).toBe("/conductor/rutas/20");
    const paradas = within(await screen.findByRole("table", { name: "Paradas" }));
    expect(screen.getByRole("table", { name: "Paradas" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    expect(paradas.getByText("09:10")).toBeTruthy();
    expect(paradas.getByText("11:45 · recibió María Rosario")).toBeTruthy();
    expect(screen.queryByText("COSTO DE LA RUTA")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a rutas" }).getAttribute("href")).toBe("/conductor/rutas");
  });
});
