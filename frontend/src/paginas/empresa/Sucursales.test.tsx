import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { sucursalesFalsas } from "../../test/pedido";

type Api = Parameters<typeof montarConApi>[0]["api"];
const montar = (api: Api = {}) =>
  montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa/sucursales", api: { "GET /sucursales": { cuerpo: sucursalesFalsas }, ...api } });

const filas = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const nueva = { ...sucursalesFalsas[1], id: 3, nombre: "La Romana", direccion: "Villa Mella, Santo Domingo Norte", usuarios: 0, pedidosMes: 0 };

async function llenar(nombre: string) {
  const modal = screen.getByRole("dialog");
  await userEvent.clear(within(modal).getByLabelText("Nombre"));
  await userEvent.type(within(modal).getByLabelText("Nombre"), nombre);
  await userEvent.selectOptions(await within(modal).findByLabelText("Dirección de recogida"), "Villa Mella, Santo Domingo Norte");
  await userEvent.click(within(modal).getByRole("button", { name: "Guardar" }));
  return modal;
}

describe("Sucursales (CA3)", () => {
  it("lista las sucursales con su dirección, encargado, usuarios, pedidos del mes y estado", async () => {
    montar();
    expect(await screen.findByText("Recoge en Calle del Sol 5, Santiago")).toBeTruthy();
    expect(filas()).toHaveLength(2);
    expect(within(filas()[0]).getByText("Principal · principal")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Encargado" })).toBeTruthy();
    expect(within(filas()[0]).getByText("ACTIVA")).toBeTruthy();
    expect(screen.getByText(/solo ve los pedidos de esa sucursal/)).toBeTruthy();
  });

  it("Sucursales: crear agrega la fila; nombre repetido (409) muestra el mensaje", async () => {
    const { fetchMock } = montar({ "POST /sucursales": { status: 409, cuerpo: { error: "Ya existe una sucursal con ese nombre" } } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Agregar sucursal" }));
    const modal = await llenar("Santiago");
    expect(await within(modal).findByText("Ya existe una sucursal con ese nombre")).toBeTruthy();
    expect(filas()).toHaveLength(2);

    montarDeNuevo(fetchMock);
    await llenar("La Romana");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(filas()).toHaveLength(3);
    expect(within(filas()[2]).getByText("La Romana")).toBeTruthy();
    expect(cuerpos(fetchMock, "/sucursales").at(-1)).toEqual({
      nombre: "La Romana", provincia: "Santo Domingo", direccion: "Villa Mella, Santo Domingo Norte", lat: 18.553, lng: -69.905,
    });
  });

  it("editar precarga los datos y reemplaza la fila", async () => {
    const { fetchMock } = montar({ "PATCH /sucursales/2": { cuerpo: { ...sucursalesFalsas[1], nombre: "Santiago Centro" } } });
    await userEvent.click(within(await screen.findByRole("row", { name: /Santiago/ })).getByRole("button", { name: "Editar" }));
    const modal = screen.getByRole("dialog", { name: "Editar sucursal" });
    expect(within(modal).getByLabelText<HTMLInputElement>("Nombre").value).toBe("Santiago");
    await userEvent.type(within(modal).getByLabelText("Nombre"), " Centro");
    await userEvent.click(within(modal).getByRole("button", { name: "Guardar" }));
    expect(await within(filas()[1]).findByText("Santiago Centro")).toBeTruthy();
    expect(cuerpos(fetchMock, "/sucursales/2")[0]).toMatchObject({ nombre: "Santiago Centro", direccion: "Calle del Sol 5, Santiago" });
  });

  it("sin nombre ni dirección no se envía", async () => {
    const { fetchMock } = montar();
    await userEvent.click(await screen.findByRole("button", { name: "+ Agregar sucursal" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByText("Escribe el nombre de la sucursal")).toBeTruthy();
    expect(screen.getByText("Elige la dirección de recogida")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  });
});

// El segundo intento responde 201 con la sucursal nueva.
function montarDeNuevo(fetchMock: ReturnType<typeof montar>["fetchMock"]) {
  const original = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === "POST" ? Promise.resolve(new Response(JSON.stringify(nueva), { status: 201 })) : original(url, init));
}


describe("Sucursales: encargado y estado (Tarea 10)", () => {
  const marta = { id: 4, nombre: "Marta Encargada", email: "marta@ozama.do", telefono: "809-555-0101", activo: true, estado: "ACTIVO", sucursal: { id: 2, nombre: "Santiago" } };
  const conEncargado = { ...sucursalesFalsas[1], encargado: { id: 4, nombre: "Marta Encargada", telefono: "809-555-0101" } };

  it("elige el encargado entre los usuarios activos de la sucursal", async () => {
    const { fetchMock } = montar({ "GET /operadores": { cuerpo: [marta] }, "PATCH /sucursales/2": { cuerpo: conEncargado } });
    await screen.findByText("Recoge en Calle del Sol 5, Santiago");
    await userEvent.click(within(filas()[1]).getByRole("button", { name: "Editar" }));
    const modal = screen.getByRole("dialog");
    await userEvent.selectOptions(await within(modal).findByLabelText("Encargado"), "Marta Encargada");
    await userEvent.click(within(modal).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/sucursales/2")).toEqual([expect.objectContaining({ encargadoId: 4 })]));
    expect(await within(filas()[1]).findByText("Marta Encargada")).toBeTruthy();
  });

  it("desactivar pide confirmación; un 409 muestra lo que falta; la principal no tiene el botón", async () => {
    montar({ "PATCH /sucursales/2/estado": { status: 409, cuerpo: { error: "Tiene 1 pedido en curso" } } });
    await screen.findByText("Recoge en Calle del Sol 5, Santiago");
    expect(within(filas()[0]).queryByRole("button", { name: "Desactivar" })).toBeNull();
    await userEvent.click(within(filas()[1]).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Tiene 1 pedido en curso")).toBeTruthy();
  });

  it("desactivada muestra INACTIVA y se puede activar", async () => {
    const inactiva = { ...sucursalesFalsas[1], estado: "INACTIVA" };
    montar({ "GET /sucursales": { cuerpo: [sucursalesFalsas[0], inactiva] }, "PATCH /sucursales/2/estado": { cuerpo: { ...inactiva, estado: "ACTIVA" } } });
    await screen.findByText("Recoge en Calle del Sol 5, Santiago");
    expect(within(filas()[1]).getByText("INACTIVA")).toBeTruthy();
    await userEvent.click(within(filas()[1]).getByRole("button", { name: "Activar" }));
    expect(await within(filas()[1]).findByText("ACTIVA")).toBeTruthy();
  });
});
