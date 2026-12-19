import { describe, expect, it } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { diaLocal } from "../../lib/formato";

const camiones = [
  { placa: "L-284519", capacidadPesoKg: 5000, capacidadVolumenM3: 24, costoPorKm: 64, modelo: "trailer", color: "#1E6FD9", vencimientoPoliza: "2026-11-01", estadoPoliza: "VENCIDO" },
  { placa: "L-301772", capacidadPesoKg: 3500, capacidadVolumenM3: 16, costoPorKm: 52, modelo: "carga", color: "#FDBC22", vencimientoPoliza: null, estadoPoliza: "SIN_FECHA" },
];

type Api = Parameters<typeof montarConApi>[0]["api"];
const montar = (api: Api = {}) =>
  montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/flota", api: { "GET /camiones": { cuerpo: camiones }, ...api } });

async function llenar(modal: HTMLElement, v: { placa?: string; peso: string; volumen: string; costo: string; seguro?: string }) {
  if (v.seguro) fireEvent.change(within(modal).getByLabelText("El seguro vence el"), { target: { value: v.seguro } });
  if (v.placa) await userEvent.type(within(modal).getByLabelText("Placa"), v.placa);
  for (const [etiqueta, valor] of [["Capacidad de peso (kg)", v.peso], ["Capacidad de volumen (m³)", v.volumen], ["Costo por km (RD$)", v.costo]] as const) {
    await userEvent.clear(within(modal).getByLabelText(etiqueta));
    await userEvent.type(within(modal).getByLabelText(etiqueta), valor);
  }
}

describe("Flota (RF-01.2)", () => {
  it("lista una tarjeta por camión con placa, capacidades y costo/km", async () => {
    montar();
    expect(await screen.findByText("L-284519")).toBeTruthy();
    expect(screen.getByText("5,000 kg")).toBeTruthy();
    expect(screen.getByText("24 m³")).toBeTruthy();
    expect(screen.getByText("RD$ 64.00/km")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Editar / })).toHaveLength(2);
    expect(screen.queryByText("Sin conductor")).toBeNull();
    expect(screen.getByText("VENCIDO")).toBeTruthy(); // RF-05.9
    expect(screen.getByText("FALTA LA FECHA")).toBeTruthy();
  });

  it("registrar camión lo agrega a la lista y muestra el toast 'Camión registrado'", async () => {
    const nuevo = { placa: "L-310245", capacidadPesoKg: 2500, capacidadVolumenM3: 12, costoPorKm: 45 };
    const { fetchMock } = montar({ "POST /camiones": { status: 201, cuerpo: nuevo } });
    await userEvent.click(await screen.findByRole("button", { name: "Registrar camión" }));
    const modal = screen.getByRole("dialog");
    await llenar(modal, { placa: "L-310245", peso: "2500", volumen: "12", costo: "45", seguro: "2029-01-31" });
    await userEvent.click(within(modal).getByRole("button", { name: "Registrar camión" }));
    expect(await screen.findByText("Camión registrado")).toBeTruthy();
    expect(screen.getByText("L-310245")).toBeTruthy();
    expect(cuerpos(fetchMock, "/camiones").at(-1)).toEqual({ ...nuevo, modelo: "carga", color: "#FDBC22", vencimientoPoliza: "2029-01-31" });
  });

  it("editar camión abre el overlay con sus datos y guarda con PATCH", async () => {
    const { fetchMock } = montar({ "PATCH /camiones/L-284519": { cuerpo: { ...camiones[0], costoPorKm: 70 } } });
    await userEvent.click(await screen.findByRole("button", { name: "Editar L-284519" }));
    const modal = screen.getByRole("dialog", { name: "Editar camión L-284519" });
    expect(within(modal).getByLabelText<HTMLInputElement>("Placa").disabled).toBe(true);
    expect(within(modal).getByLabelText<HTMLInputElement>("Capacidad de peso (kg)").value).toBe("5000");
    await llenar(modal, { peso: "5000", volumen: "24", costo: "70", seguro: "2028-11-01" });
    await userEvent.click(within(modal).getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("RD$ 70.00/km")).toBeTruthy();
    expect(screen.getByText("Camión actualizado")).toBeTruthy();
    expect(cuerpos(fetchMock, "/camiones/L-284519")[0]).toEqual({ capacidadPesoKg: 5000, capacidadVolumenM3: 24, costoPorKm: 70, modelo: "trailer", color: "#1E6FD9", vencimientoPoliza: "2028-11-01" });
  });

  it("elige ilustración y color (fijo u otro) y los envía", async () => {
    const { fetchMock } = montar({ "PATCH /camiones/L-301772": { cuerpo: { ...camiones[1], modelo: "trailer", color: "#123ABC" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Editar L-301772" }));
    const modal = screen.getByRole("dialog");
    await userEvent.click(within(modal).getByRole("radio", { name: "Tráiler" }));
    await userEvent.click(within(modal).getByRole("radio", { name: "Rojo" }));
    expect(within(modal).getByRole<HTMLInputElement>("radio", { name: "Rojo" }).checked).toBe(true);
    fireEvent.input(within(modal).getByLabelText("Otro color"), { target: { value: "#123abc" } });
    expect(within(modal).getByRole<HTMLInputElement>("radio", { name: "Rojo" }).checked).toBe(false);
    await userEvent.click(within(modal).getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Camión actualizado")).toBeTruthy();
    expect(cuerpos(fetchMock, "/camiones/L-301772")[0]).toMatchObject({ modelo: "trailer", color: "#123ABC" });
  });

  it("placa duplicada (409) muestra el error en el formulario", async () => {
    montar({ "POST /camiones": { status: 409, cuerpo: { error: "Ya existe un camión con esa placa" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Registrar camión" }));
    const modal = screen.getByRole("dialog");
    await llenar(modal, { placa: "L-284519", peso: "5000", volumen: "24", costo: "64", seguro: "2029-01-31" });
    await userEvent.click(within(modal).getByRole("button", { name: "Registrar camión" }));
    expect(await within(modal).findByText("Ya existe un camión con esa placa")).toBeTruthy();
    expect(screen.getAllByText("L-284519")).toHaveLength(1);
  });

  it("sin placa o con números fuera de rango no se envía", async () => {
    const { fetchMock } = montar();
    await userEvent.click(await screen.findByRole("button", { name: "Registrar camión" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Registrar camión" }));
    expect(screen.getByText("Escribe la placa")).toBeTruthy();
    expect(screen.getByText("Indica cuándo vence el seguro")).toBeTruthy();
    expect(screen.getAllByText("Debe estar entre 0.01 y 99,999,999")).toHaveLength(3);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  });

  it("si la lista no carga muestra el error", async () => {
    montar({ "GET /camiones": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });
});

describe("Flota: días no disponibles (RF-05.7)", () => {
  const hoy = diaLocal(new Date().toISOString());
  const taller = { id: 7, placa: "L-284519", conductorId: null, desde: hoy, hasta: null, motivo: "Taller" };

  it("el camión fuera de servicio hoy dice NO DISPONIBLE; el modal lista, agrega y quita días", async () => {
    const { fetchMock } = montar({
      "GET /indisponibilidades": { cuerpo: [taller] }, "POST /indisponibilidades": { status: 201, cuerpo: { ...taller, id: 8 } },
      "DELETE /indisponibilidades/7": { status: 204 },
    });
    const tarjeta = (await screen.findByText("L-284519")).closest<HTMLElement>("article") ?? document.body;
    expect(within(tarjeta).getByText("NO DISPONIBLE")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Días no disponibles de L-301772" }));
    const modal = screen.getByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Desde"), { target: { value: "2030-01-10" } });
    fireEvent.change(within(modal).getByLabelText("Hasta (opcional)"), { target: { value: "2030-01-12" } });
    await userEvent.type(within(modal).getByLabelText("Motivo (opcional)"), "Mantenimiento");
    await userEvent.click(within(modal).getByRole("button", { name: "Agregar" }));
    expect(cuerpos(fetchMock, "/indisponibilidades")).toEqual([{ placa: "L-301772", desde: "2030-01-10", hasta: "2030-01-12", motivo: "Mantenimiento" }]);
    await userEvent.click(within(modal).getByRole("button", { name: "Cerrar" }));
    await userEvent.click(screen.getByRole("button", { name: "Días no disponibles de L-284519" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Quitar/ }));
    expect(fetchMock.mock.calls.some(([u, i]) => u.endsWith("/indisponibilidades/7") && i?.method === "DELETE")).toBe(true);
  });

  it("el 409 (una ruta en esas fechas) se muestra en el modal", async () => {
    montar({ "GET /indisponibilidades": { cuerpo: [] }, "POST /indisponibilidades": { status: 409, cuerpo: { error: "Tiene la ruta R-0031 en esas fechas: reasígnala antes" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Días no disponibles de L-284519" }));
    const modal = screen.getByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Desde"), { target: { value: "2030-01-10" } });
    await userEvent.click(within(modal).getByRole("button", { name: "Agregar" }));
    expect((await within(modal).findByRole("alert")).textContent).toBe("Tiene la ruta R-0031 en esas fechas: reasígnala antes");
  });
});
