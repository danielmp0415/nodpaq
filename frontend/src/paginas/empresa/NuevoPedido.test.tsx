import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Rol, Sucursal } from "../../api/tipos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { evaluacionFalsa, pedidoFalso, sucursalesFalsas } from "../../test/pedido";
import { fechaMinima } from "./NuevoPedido";

type Api = Parameters<typeof montarConApi>[0]["api"];

const creado = { status: 201, cuerpo: { pedido: pedidoFalso(), evaluacion: evaluacionFalsa() } };

type Opciones = { rol?: Rol; sucursalId?: number; sucursales?: Sucursal[]; api?: Api };

async function montar({ rol = "CLIENTE", sucursalId = 2, sucursales = sucursalesFalsas, api = {} }: Opciones = {}) {
  const r = montarConApi({
    rol, ruta: "/empresa/pedidos/nuevo", perfil: { sucursal: { id: sucursalId, nombre: "x" } },
    api: { "GET /sucursales": { cuerpo: sucursales }, "POST /pedidos": creado, ...api },
  });
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  return r;
}

async function llenar({ peso = "800", volumen = "3", bultos = "12" } = {}) {
  await userEvent.selectOptions(await screen.findByLabelText("Destino (entrega)"), "Villa Mella, Santo Domingo Norte");
  if (peso) await userEvent.type(screen.getByLabelText("Peso (kg)"), peso);
  if (volumen) await userEvent.type(screen.getByLabelText("Volumen (m³)"), volumen);
  if (bultos) await userEvent.type(screen.getByLabelText("Bultos"), bultos);
}

const crear = () => userEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

function diferida() {
  let resolver = () => {};
  const espera = new Promise<void>((r) => (resolver = r));
  return { espera, resolver };
}

describe("Nuevo pedido", () => {
  it("envío correcto: muestra 07a0 mientras espera y luego la evaluación", async () => {
    const d = diferida();
    const { router, fetchMock } = await montar({ api: { "POST /pedidos": { ...creado, espera: d.espera } } });
    await llenar();
    await crear();
    expect(await screen.findByText(/Buscando la ruta más barata/)).toBeTruthy();
    expect(screen.getByText(/Evaluando rutas con fecha compatible/)).toBeTruthy();
    d.resolver();
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/evaluacion"));
    expect(await screen.findByText("Excede volumen disponible")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos")[0]).toEqual({
      origen: { direccion: "Calle del Sol 5, Santiago", provincia: "Santiago", lat: 19.45, lng: -70.69 },
      destino: { direccion: "Villa Mella, Santo Domingo Norte", provincia: "Santo Domingo", lat: 18.553, lng: -69.905 },
      pesoKg: 800, volumenM3: 3, bultos: 12, fechaRecogida: fechaMinima(),
    });
  });

  it("doble clic en Crear pedido envía una sola vez", async () => {
    const d = diferida();
    const { fetchMock } = await montar({ api: { "POST /pedidos": { ...creado, espera: d.espera } } });
    await llenar();
    await userEvent.dblClick(screen.getByRole("button", { name: "Crear pedido" }));
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(1);
    d.resolver();
  });

  it("error 502 conserva lo escrito y muestra el mensaje del backend", async () => {
    await montar({ api: { "POST /pedidos": { status: 502, cuerpo: { error: "No se pudo calcular la distancia" } } } });
    await llenar();
    await userEvent.type(screen.getByLabelText("Descripción de la carga (opcional)"), "Cajas de jugo");
    await crear();
    expect(await screen.findByText("No se pudo calcular la distancia")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Peso (kg)").value).toBe("800");
    expect(screen.getByLabelText<HTMLInputElement>("Descripción de la carga (opcional)").value).toBe("Cajas de jugo");
    expect(screen.getByLabelText<HTMLSelectElement>("Destino (entrega)").value).toBe("Villa Mella, Santo Domingo Norte");
  });

  it("pesoKg 0 o sin origen no envía y marca el campo", async () => {
    const sinCoordenadas: Sucursal[] = sucursalesFalsas.map((s) => ({ ...s, lat: null, lng: null }));
    const { fetchMock } = await montar({ sucursales: sinCoordenadas });
    await llenar({ peso: "0" });
    await crear();
    expect(screen.getByLabelText("Peso (kg)").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Origen (recogida)").getAttribute("aria-invalid")).toBe("true");
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(0);
  });

  it("bultos vacío o 0 no envía y marca el campo", async () => {
    const { fetchMock } = await montar();
    await llenar({ bultos: "" });
    await crear();
    expect(screen.getByLabelText("Bultos").getAttribute("aria-invalid")).toBe("true");
    await userEvent.type(screen.getByLabelText("Bultos"), "0");
    await crear();
    expect(screen.getByLabelText("Bultos").getAttribute("aria-invalid")).toBe("true");
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(0);
  });

  it.each([
    { rol: "ADMIN_CLIENTE", sucursalId: 1, nombre: "Principal", direccion: "Av. 27 de Febrero 100" },
    { rol: "CLIENTE", sucursalId: 2, nombre: "Santiago", direccion: "Calle del Sol 5, Santiago" },
  ] as const)(
    "AC y CL ven su sucursal fija, origen precargado y no envían sucursalId ($rol)", async ({ rol, sucursalId, nombre, direccion }) => {
      const { fetchMock } = await montar({ rol, sucursalId });
      expect(await screen.findByText(`Sucursal ${nombre}`)).toBeTruthy();
      expect(screen.queryByRole("combobox", { name: /Sucursal/ })).toBeNull();
      await waitFor(() => expect(screen.getByLabelText<HTMLSelectElement>("Origen (recogida)").value).toBe(direccion));
      await llenar();
      await crear();
      await waitFor(() => expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(1));
      const cuerpo = cuerpos(fetchMock, "/pedidos")[0];
      expect(cuerpo).not.toHaveProperty("sucursalId");
      expect(cuerpo?.origen).toMatchObject({ direccion });
    });

  it("vista previa en vivo muestra los datos escritos", async () => {
    await montar();
    await llenar();
    expect(screen.getByText("Calle del Sol 5 – Villa Mella")).toBeTruthy();
    expect(screen.getByText("800 kg")).toBeTruthy();
    expect(screen.getByText("3 m³")).toBeTruthy();
  });

  it("si falla la carga de la sucursal se muestra el error", async () => {
    await montar({ api: { "GET /sucursales": { status: 500, cuerpo: { error: "Falló la base de datos" } } } });
    expect(await screen.findByText("Falló la base de datos")).toBeTruthy();
  });
});

describe("fechaMinima", () => {
  it("es mañana antes de las 18:00 y pasado mañana desde las 18:00 (hora local)", () => {
    expect(fechaMinima(new Date(2026, 10, 30, 17, 59))).toBe("2026-12-01");
    expect(fechaMinima(new Date(2026, 10, 30, 18, 0))).toBe("2026-12-02");
    expect(fechaMinima(new Date(2026, 11, 31, 9, 0))).toBe("2027-01-01");
  });
});
