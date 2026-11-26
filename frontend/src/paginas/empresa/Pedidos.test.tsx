import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConApi } from "../../test/montar";
import { pedidoFalso, sucursalesFalsas } from "../../test/pedido";

const pedidos = [
  pedidoFalso(),
  pedidoFalso({ id: 142, estado: "EN_TRANSITO", sucursal: { id: 1, nombre: "Principal" }, destino: { direccion: "ZF Las Américas, Santo Domingo Este", provincia: "Santo Domingo", lat: 18.43, lng: -69.67 } }),
  pedidoFalso({ id: 117, estado: "ENTREGADO", pesoKg: 1200, volumenM3: 4.5, precioCotizado: 2369.83 }),
];

const montar = (rol: "CLIENTE" | "ADMIN_CLIENTE", ruta = "/empresa/pedidos", lista = pedidos) =>
  montarConApi({
    rol, ruta, perfil: { sucursal: { id: 2, nombre: "Santiago" } },
    api: { "GET /pedidos": { cuerpo: lista }, "GET /sucursales": { cuerpo: sucursalesFalsas } },
  });

const filas = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("Pedidos (08, CA2, 08b)", () => {
  it("Pedidos filtra por estado y por texto; CLIENTE no ve la columna ni el filtro de sucursal", async () => {
    montar("CLIENTE");
    expect(await screen.findByRole("heading", { name: "Pedidos de la sucursal Santiago" })).toBeTruthy();
    expect(filas()).toHaveLength(3);
    expect(screen.getByText("1,200 kg · 4.5 m³")).toBeTruthy();
    expect(screen.getByText("RD$ 2,369.83")).toBeTruthy();
    expect(screen.getAllByText("Vie 20 nov", { selector: "td" })).toHaveLength(3);
    expect(screen.queryByRole("columnheader", { name: "Sucursal" })).toBeNull();
    expect(screen.queryByLabelText("Sucursal")).toBeNull();

    await userEvent.click(screen.getByRole("checkbox", { name: "Entregado" }));
    expect(filas()).toHaveLength(2);
    await userEvent.type(screen.getByLabelText("Buscar por código o dirección"), "américas");
    expect(filas()).toHaveLength(1);
    expect(within(filas()[0]).getByText("PED-0142")).toBeTruthy();
    await userEvent.clear(screen.getByLabelText("Buscar por código o dirección"));
    await userEvent.type(screen.getByLabelText("Buscar por código o dirección"), "ped-0148");
    expect(filas()).toHaveLength(1);
    await userEvent.type(screen.getByLabelText("Buscar por código o dirección"), "9");
    expect(screen.getByText("Ningún pedido coincide con los filtros.")).toBeTruthy();
  });

  it("ADMIN_CLIENTE ve la columna Sucursal y el filtro cambia ?sucursal=", async () => {
    const { router, fetchMock } = montar("ADMIN_CLIENTE");
    expect(await screen.findByRole("heading", { name: "Pedidos" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Sucursal" })).toBeTruthy();
    expect(within(filas()[1]).getByText("Principal")).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Sucursal"), "Santiago");
    expect(router.state.location.search).toBe("?sucursal=2");
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/pedidos?sucursalId=2"))).toBe(true));
    await userEvent.selectOptions(await screen.findByLabelText("Sucursal"), "Todas las sucursales");
    expect(router.state.location.search).toBe("");
  });

  it("sin pedidos muestra el estado vacío con 'Crear pedido'", async () => {
    const { router } = montar("CLIENTE", "/empresa/pedidos", []);
    expect(await screen.findByText("Aún no tienes pedidos")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Crear pedido" }));
    expect(router.state.location.pathname).toBe("/empresa/pedidos/nuevo");
  });

  it("acciones de fila navegan a resumen, plan de ruta y recibo", async () => {
    const { router } = montar("CLIENTE");
    await screen.findByText("PED-0148");
    const destinos = { "Ver resumen": "/empresa/pedidos/148", "Ver plan de ruta": "/empresa/pedidos/148/ruta", "Ver recibo": "/empresa/pedidos/148/recibo" };
    for (const [texto, ruta] of Object.entries(destinos)) {
      await router.navigate("/empresa/pedidos");
      const menu = (await screen.findByLabelText("Acciones de PED-0148")).closest("details")!;
      await userEvent.click(within(menu).getByLabelText("Acciones de PED-0148"));
      expect(menu.open).toBe(true);
      await userEvent.click(within(menu).getByRole("link", { name: texto }));
      expect(router.state.location.pathname).toBe(ruta);
    }
  });

  it("error al cargar muestra ErrorAlCargar con 'Reintentar'", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos", api: { "GET /pedidos": { status: 500, cuerpo: { error: "Falló la lista" } } } });
    expect(await screen.findByText("Falló la lista")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
