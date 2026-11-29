import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PanelEmpresaDTO } from "../../api/tipos";
import { montarConApi } from "../../test/montar";
import { pedidoFalso } from "../../test/pedido";

const proxima = pedidoFalso({ id: 139, origen: { direccion: "Zona Industrial de Herrera, Santo Domingo Oeste", provincia: "Santo Domingo", lat: 18.48, lng: -69.97 }, horaRecogidaEstimada: "2026-11-20T12:10:00Z" });

const panel = (extra: Partial<PanelEmpresaDTO> = {}): PanelEmpresaDTO => ({
  pedidosActivos: 4, asignados: 3, enTransito: 1, proximaRecogida: proxima, gastoMes: 184320, ahorroMes: 41900,
  ahorroTotal: 2052.87, individualTotal: 9000, ocupacionMedia: 0.77, recientes: [pedidoFalso(), proxima], ...extra,
});

const panelAdmin = panel({
  usuarios: 12,
  porSucursal: [
    { id: 1, nombre: "Santo Domingo", direccion: "Av. Máximo Gómez 112", usuarios: 5, pedidosActivos: 11, gastoMes: 92410, ahorroMes: 21300 },
    { id: 2, nombre: "Santiago", direccion: "Av. 27 de Febrero 45", usuarios: 4, pedidosActivos: 8, gastoMes: 61780, ahorroMes: 13950 },
    { id: 3, nombre: "La Romana", direccion: "Calle Duarte 18", usuarios: 3, pedidosActivos: 0, gastoMes: 0, ahorroMes: 0 },
  ],
});

const montarCliente = () =>
  montarConApi({
    rol: "CLIENTE", ruta: "/empresa", perfil: { sucursal: { id: 2, nombre: "Santiago" } },
    api: { "GET /panel/empresa": { cuerpo: panel() }, "GET /pedidos": { cuerpo: [pedidoFalso(), proxima, pedidoFalso({ id: 150 })] } },
  });

const montarAdmin = () =>
  montarConApi({
    rol: "ADMIN_CLIENTE", ruta: "/empresa",
    perfil: { organizacion: { tipo: "EMPRESA", id: 1, nombre: "Distribuidora Ozama", rnc: "1", contacto: null, correo: null, estado: "ACTIVA" } },
    api: { "GET /panel/empresa": { cuerpo: panelAdmin }, "GET /pedidos": { cuerpo: [] }, "GET /sucursales": { cuerpo: [] } },
  });

describe("Panel de la empresa (05, CA1)", () => {
  it("Panel de CLIENTE muestra activos, próxima recogida y ahorro acumulado, sin tabla por sucursal", async () => {
    montarCliente();
    expect(await screen.findByText("Pedidos de la sucursal Santiago: activos, próxima recogida y ahorro.")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("3 asignados a ruta · 1 en tránsito")).toBeTruthy();
    expect(screen.getByText("Vie 20 nov · 08:10")).toBeTruthy();
    expect(screen.getByText("Zona Industrial de Herrera")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver plan de ruta" }).getAttribute("href")).toBe("/empresa/pedidos/139/ruta");
    expect(screen.getByText("RD$ 2,052.87")).toBeTruthy();
    expect(await screen.findByText("vs. envío individual · 3 pedidos")).toBeTruthy();
    const recientes = screen.getByRole("table", { name: "Pedidos recientes" });
    expect(within(recientes).getByText("PED-0148")).toBeTruthy();
    expect(within(recientes).getByText("Calle del Sol 5 – Villa Mella")).toBeTruthy();
    expect(within(recientes).getAllByText("ESTIMADO")).toHaveLength(2);
    expect(within(recientes).queryByText("Sucursal")).toBeNull();
    expect(screen.queryByText("Por sucursal")).toBeNull();
    expect(screen.queryByText("Usuarios")).toBeNull();
  });

  it("si falla el conteo de pedidos, el panel se muestra igual sin '· n pedidos'", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel() }, "GET /pedidos": { status: 500, cuerpo: { error: "Falló" } } } });
    expect(await screen.findByText("vs. envío individual")).toBeTruthy();
    expect(screen.getByText("RD$ 2,052.87")).toBeTruthy();
    expect(screen.queryByText("Falló")).toBeNull();
  });

  it("sin próxima recogida lo dice", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel({ proximaRecogida: null }) }, "GET /pedidos": { cuerpo: [] } } });
    expect(await screen.findByText("Sin recogidas programadas")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ver plan de ruta" })).toBeNull();
  });

  it("Panel de ADMIN_CLIENTE muestra gasto y ahorro del mes, ocupación, usuarios y una fila por sucursal", async () => {
    montarAdmin();
    expect(await screen.findByText("Todas las sucursales de Distribuidora Ozama en un vistazo.")).toBeTruthy();
    expect(screen.getByText("En 2 sucursales")).toBeTruthy();
    expect(screen.getByText(/^GASTO DE [A-ZÁÉÍÓÚ]+$/)).toBeTruthy();
    expect(screen.getByText("RD$ 184,320.00")).toBeTruthy();
    expect(screen.getByText("Ahorro: RD$ 41,900.00")).toBeTruthy();
    expect(screen.getByText("77 %")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    const tabla = screen.getByRole("table", { name: "Por sucursal" });
    expect(within(tabla).getAllByRole("row")).toHaveLength(4);
    expect(within(tabla).getByText("Av. Máximo Gómez 112")).toBeTruthy();
    expect(within(tabla).getByText("RD$ 92,410.00")).toBeTruthy();
    expect(within(tabla).getByText("RD$ 13,950.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Administrar sucursales" }).getAttribute("href")).toBe("/empresa/sucursales");
    expect(within(screen.getByRole("table", { name: "Pedidos recientes" })).getAllByText("Santiago").length).toBeGreaterThan(0);
  });

  it("'Ver pedidos' de una sucursal abre Pedidos filtrado por esa sucursal", async () => {
    const { router, fetchMock } = montarAdmin();
    const tabla = await screen.findByRole("table", { name: "Por sucursal" });
    const fila = within(tabla).getByText("Santiago").closest("tr");
    await userEvent.click(within(fila!).getByRole("link", { name: "Ver pedidos" }));
    expect(router.state.location.pathname).toBe("/empresa/pedidos");
    expect(router.state.location.search).toBe("?sucursal=2");
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/pedidos?sucursalId=2"))).toBe(true));
  });

  it("error al cargar muestra ErrorAlCargar con 'Reintentar'", async () => {
    const { fetchMock } = montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { status: 500, cuerpo: { error: "Falló el panel" } }, "GET /pedidos": { cuerpo: [] } } });
    expect(await screen.findByText("Falló el panel")).toBeTruthy();
    const antes = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(antes));
  });
});
