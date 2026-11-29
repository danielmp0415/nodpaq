import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { simularApi } from "../../test/fetch";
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

function diferida() {
  let resolver = () => {};
  const espera = new Promise<void>((r) => (resolver = r));
  return { espera, resolver };
}

const menuDe = async (codigo: string) => (await screen.findByLabelText(`Acciones de ${codigo}`)).closest<HTMLElement>("[data-menu]")!;
const abrir = (codigo: string) => userEvent.click(screen.getByLabelText(`Acciones de ${codigo}`));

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
      const menu = await menuDe("PED-0148");
      expect(within(menu).queryByRole("link")).toBeNull();
      await abrir("PED-0148");
      await userEvent.click(within(menu).getByRole("link", { name: texto }));
      expect(router.state.location.pathname).toBe(ruta);
    }
  });

  it("el menú de acciones se cierra con Escape, con un clic fuera y al abrir el de otra fila", async () => {
    montar("CLIENTE");
    const [m148, m142] = [await menuDe("PED-0148"), await menuDe("PED-0142")];
    await abrir("PED-0148");
    expect(within(m148).getAllByRole("link")).toHaveLength(3);
    await abrir("PED-0142");
    expect(within(m148).queryByRole("link")).toBeNull();
    expect(within(m142).getAllByRole("link")).toHaveLength(3);
    expect(screen.getAllByRole("link", { name: "Ver resumen" })).toHaveLength(1);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Ver resumen" })).toBeNull();
    await abrir("PED-0142");
    await userEvent.click(screen.getByRole("heading", { name: "Pedidos de la sucursal Santiago" }));
    expect(screen.queryByRole("link", { name: "Ver resumen" })).toBeNull();
  });

  it("al cambiar la sucursal el filtro sigue montado (con foco) mientras carga la nueva lista", async () => {
    montar("ADMIN_CLIENTE");
    const select = await screen.findByLabelText("Sucursal");
    const lenta = diferida();
    simularApi({ "GET /pedidos": { cuerpo: [pedidoFalso({ id: 160 })], espera: lenta.espera }, "GET /sucursales": { cuerpo: sucursalesFalsas } });
    await userEvent.selectOptions(select, "Santiago");
    expect(screen.getByLabelText("Sucursal")).toBe(select);
    expect(document.activeElement).toBe(select);
    expect(screen.queryByText("Cargando…")).toBeNull();
    expect(screen.getByText("PED-0148")).toBeTruthy(); // la lista anterior sigue a la vista
    lenta.resolver();
    expect(await screen.findByText("PED-0160")).toBeTruthy();
    expect(screen.getByLabelText("Sucursal")).toBe(select);
  });

  it("error al cargar muestra ErrorAlCargar con 'Reintentar'", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos", api: { "GET /pedidos": { status: 500, cuerpo: { error: "Falló la lista" } } } });
    expect(await screen.findByText("Falló la lista")).toBeTruthy();
    simularApi({ "GET /pedidos": { cuerpo: pedidos } });
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("PED-0148")).toBeTruthy();
  });

  it("pagina de 10 en 10 y al filtrar vuelve a la primera página", async () => {
    const muchos = Array.from({ length: 23 }, (_, i) => pedidoFalso({ id: 200 + i, estado: i < 3 ? "ENTREGADO" : "ASIGNADO" }));
    montar("CLIENTE", "/empresa/pedidos", muchos);
    expect(await screen.findByText("Mostrando 1–10 de 23")).toBeTruthy();
    expect(filas()).toHaveLength(10);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Anterior" }).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Página 3 de 3")).toBeTruthy();
    expect(filas()).toHaveLength(3);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Siguiente" }).disabled).toBe(true);
    await userEvent.click(screen.getByLabelText("Entregado"));
    expect(screen.getByText("Mostrando 1–10 de 20")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Mostrando 11–20 de 20")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar por código o dirección"), "PED-022");
    expect(filas().map((f) => f.querySelector("td")?.textContent)).toEqual(["PED-0220", "PED-0221", "PED-0222"]);
    expect(screen.queryByRole("navigation", { name: "Paginación" })).toBeNull(); // cabe en una página
  });

  it("cancela desde el menú de la fila pidiendo confirmación y recarga la lista", async () => {
    const { fetchMock } = montarConApi({
      rol: "CLIENTE", ruta: "/empresa/pedidos", perfil: { sucursal: { id: 2, nombre: "Santiago" } },
      api: {
        "GET /pedidos": { cuerpo: [pedidoFalso(), pedidoFalso({ id: 117, estado: "EN_TRANSITO", cargoCancelacion: null })] },
        "POST /pedidos/148/cancelar": { cuerpo: { pedido: pedidoFalso({ estado: "CANCELADO" }), cargo: { porcentaje: 0.2, monto: 322.56 } } },
      },
    });
    await screen.findByLabelText("Acciones de PED-0117");
    await abrir("PED-0117");
    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull(); // ya recogido
    await abrir("PED-0148");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar pedido" }));
    const modal = screen.getByRole("dialog", { name: "Cancelar pedido" });
    expect(within(modal).getByText("Se cobrará un cargo de RD$ 322.56 (20 % del precio vigente) en este momento.")).toBeTruthy();
    await userEvent.click(within(modal).getByRole("button", { name: "Volver" }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    await abrir("PED-0148");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar pedido" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
    expect(await screen.findByText("Pedido PED-0148 cancelado")).toBeTruthy();
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/pedidos")).length).toBe(2));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("la plataforma no puede cancelar desde la lista", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos", api: { "GET /pedidos": { cuerpo: [pedidoFalso()] } } });
    await userEvent.click(await screen.findByLabelText("Acciones de PED-0148"));
    expect(screen.getByRole("link", { name: "Ver resumen" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
  });
});
