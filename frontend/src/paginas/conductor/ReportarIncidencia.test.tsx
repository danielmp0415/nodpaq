import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { paradaFalsa, rutaFalsa } from "../../test/ruta";

const paradas = [
  paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }), paradaFalsa(1, ["RECOGIDA", 142]),
  paradaFalsa(2, ["ENTREGA", 142]), paradaFalsa(3, ["ENTREGA", 140]),
];
const tipos = [{ id: 1, nombre: "Retraso" }, { id: 2, nombre: "Avería del vehículo" }, { id: 4, nombre: "Carga dañada" }];
const montar = () => montarConApi({
  rol: "CONDUCTOR", ruta: "/conductor/rutas/26/incidencia",
  api: { "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] }, "GET /tipos-incidencia": { cuerpo: tipos }, "POST /incidencias": { status: 201 } },
});
// Se define solo `geolocation` en el navigator real (reemplazarlo entero rompía otras partes de la app).
const geo = (getCurrentPosition: unknown) => Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
const enviar = () => userEvent.click(screen.getByRole("button", { name: "Enviar reporte" }));

afterEach(() => Reflect.deleteProperty(navigator, "geolocation"));

describe("Reportar incidencia", () => {
  it("exige detalle y envía tipoId, pedidoId (parada actual por defecto) y requiereReasignacion", async () => {
    const { fetchMock, router } = montar();
    await userEvent.click(await screen.findByLabelText("Avería del vehículo"));
    await enviar();
    expect((await screen.findByRole("alert")).textContent).toBe("Describe qué pasó");
    expect(cuerpos(fetchMock, "/incidencias")).toHaveLength(0);
    await userEvent.type(screen.getByLabelText("Detalle"), "Se pinchó una goma");
    await userEvent.click(screen.getByLabelText("Necesito que pasen la carga a otro camión"));
    await enviar();
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    expect(cuerpos(fetchMock, "/incidencias")).toEqual([{ pedidoId: 142, tipoId: 2, detalle: "Se pinchó una goma", requiereReasignacion: true }]);
    expect(await screen.findByText("Reporte enviado")).toBeTruthy();
  });

  it("ofrece solo las paradas pendientes y envía el pedido de la elegida", async () => {
    const { fetchMock } = montar();
    const select = await screen.findByLabelText("Parada afectada");
    expect(Array.from((select as HTMLSelectElement).options).map((o) => o.textContent)).toEqual([
      "2 · Recogida · Empresa 142", "3 · Entrega · Empresa 142", "4 · Entrega · Empresa 140",
    ]);
    await userEvent.selectOptions(select, "4 · Entrega · Empresa 140");
    await userEvent.type(screen.getByLabelText("Detalle"), "Nadie atiende");
    await enviar();
    await waitFor(() => expect(cuerpos(fetchMock, "/incidencias")[0]).toMatchObject({ pedidoId: 140, tipoId: 1, requiereReasignacion: false }));
  });

  it("envía lat y lng cuando el conductor permite la ubicación", async () => {
    geo((ok: PositionCallback) => ok({ coords: { latitude: 18.5, longitude: -69.9 } } as GeolocationPosition));
    const { fetchMock } = montar();
    await userEvent.type(await screen.findByLabelText("Detalle"), "Tráfico");
    await enviar();
    await waitFor(() => expect(cuerpos(fetchMock, "/incidencias")[0]).toMatchObject({ lat: 18.5, lng: -69.9 }));
  });

  it("geolocalización denegada envía sin lat/lng", async () => {
    geo((_ok: PositionCallback, fallo: PositionErrorCallback) => fallo({ code: 1 } as GeolocationPositionError));
    const { fetchMock } = montar();
    await userEvent.type(await screen.findByLabelText("Detalle"), "Tráfico");
    await enviar();
    await waitFor(() => expect(cuerpos(fetchMock, "/incidencias")).toHaveLength(1));
    expect(cuerpos(fetchMock, "/incidencias")[0]).not.toHaveProperty("lat");
  });

  it("si la ubicación nunca responde, envía igual a los 5 s", async () => {
    geo(vi.fn());
    const { fetchMock } = montar();
    await userEvent.type(await screen.findByLabelText("Detalle"), "Tráfico");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(screen.getByRole("button", { name: "Enviar reporte" }));
    await vi.advanceTimersByTimeAsync(4900);
    expect(cuerpos(fetchMock, "/incidencias")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    vi.useRealTimers();
    await waitFor(() => expect(cuerpos(fetchMock, "/incidencias")).toHaveLength(1));
    expect(cuerpos(fetchMock, "/incidencias")[0]).not.toHaveProperty("lat");
  });

  it("muestra el panel 'Qué pasa después'", async () => {
    montar();
    expect(await screen.findByText("Qué pasa después")).toBeTruthy();
  });
});
