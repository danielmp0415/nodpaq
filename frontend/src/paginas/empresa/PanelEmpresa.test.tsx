import { describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PanelEmpresaDTO } from "../../api/tipos";
import { hora, ultimosMeses } from "../../lib/formato";
import { montarConApi } from "../../test/montar";
import { pedidoFalso } from "../../test/pedido";

const proxima = pedidoFalso({ id: 139, origen: { direccion: "Zona Industrial de Herrera, Santo Domingo Oeste", provincia: "Santo Domingo", lat: 18.48, lng: -69.97 }, horaRecogidaEstimada: "2026-11-20T12:10:00Z" });

const panel = (extra: Partial<PanelEmpresaDTO> = {}): PanelEmpresaDTO => ({
  pedidosActivos: 4, asignados: 3, enTransito: 1, proximaRecogida: proxima, gastoMes: 184320, ahorroMes: 41900,
  ahorroTotal: 2052.87, individualTotal: 9000, totalPedidos: 3, ocupacionMedia: 0.77, puntualidad: { entregas: 18, puntualidad: 0.94 }, recientes: [pedidoFalso(), proxima], enCamino: [],
  enDevolucion: { n: 0, pedidoId: null }, conReclamo: { n: 0, pedidoId: null }, sinCalificar: { n: 0, pedidoId: null }, ...extra,
  serie: ultimosMeses(12).map((mes, i) => ({ mes, pedidos: i + 1, gasto: 1000 * i, ahorro: 200 * i })),
  pedidosPorEstado: [{ estado: "ENTREGADO", n: 3 }, { estado: "EN_TRANSITO", n: 1 }],
});

const panelAdmin = panel({
  porSucursal: [
    { id: 1, nombre: "Santo Domingo", direccion: "Av. Máximo Gómez 112", usuarios: 5, pedidosActivos: 11, gastoMes: 92410, ahorroMes: 21300, ahorroTotal: 187450.5 },
    { id: 2, nombre: "Santiago", direccion: "Av. 27 de Febrero 45", usuarios: 4, pedidosActivos: 8, gastoMes: 61780, ahorroMes: 13950, ahorroTotal: 98200 },
    { id: 3, nombre: "La Romana", direccion: "Calle Duarte 18", usuarios: 3, pedidosActivos: 0, gastoMes: 0, ahorroMes: 0, ahorroTotal: 0 },
  ],
});

const montarCliente = (ruta = "/empresa") =>
  montarConApi({
    rol: "CLIENTE", ruta, perfil: { sucursal: { id: 2, nombre: "Santiago" } },
    api: { "GET /panel/empresa": { cuerpo: panel() } },
  });

const montarAdmin = (ruta = "/empresa") =>
  montarConApi({
    rol: "ADMIN_CLIENTE", ruta,
    perfil: { organizacion: { tipo: "EMPRESA", id: 1, nombre: "Distribuidora Ozama", rnc: "1", contacto: null, correo: null, estado: "ACTIVA" } },
    api: { "GET /panel/empresa": { cuerpo: panelAdmin }, "GET /pedidos": { cuerpo: [] }, "GET /sucursales": { cuerpo: [] } },
  });

describe("Panel de la empresa (05, CA1)", () => {
  it("Panel de CLIENTE muestra activos, próxima recogida y ahorro acumulado, sin tabla por sucursal", async () => {
    const { fetchMock } = montarCliente();
    expect(await screen.findByText("Pedidos de la sucursal Santiago: activos, próxima recogida y ahorro.")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("3 asignados a ruta · 1 en tránsito")).toBeTruthy();
    expect(screen.getByText("Vie 20 nov · 08:10")).toBeTruthy();
    expect(screen.getByText("Zona Industrial de Herrera")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver plan de ruta" }).getAttribute("href")).toBe("/empresa/pedidos/139/ruta");
    expect(screen.getByText("RD$ 2,052.87")).toBeTruthy();
    expect(screen.getByText("Pagaste 23 % menos que enviando solo · 3 pedidos")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/pedidos"))).toBe(false); // el conteo viene en el panel
    const recientes = screen.getByRole("table", { name: "Pedidos recientes" });
    expect(within(recientes).getByText("PED-0148")).toBeTruthy();
    expect(within(recientes).getByText("Calle del Sol 5 – Villa Mella")).toBeTruthy();
    expect(within(recientes).getAllByText("ESTIMADO")).toHaveLength(2);
    expect(within(recientes).queryByText("Sucursal")).toBeNull();
    expect(screen.queryByText("Por sucursal")).toBeNull();
    expect(screen.queryByText("Usuarios")).toBeNull();
  });

  it("sin ahorro no dice ningún porcentaje", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel({ ahorroTotal: 0, individualTotal: 0, totalPedidos: 0 }) } } });
    expect(await screen.findByText("vs. envío individual · 0 pedidos")).toBeTruthy();
  });

  it("gasto y ahorro se comparan con el mes anterior", async () => {
    montarAdmin(`/empresa?mes=${ultimosMeses(12)[10] ?? ""}`);
    const tarjeta = within((await screen.findByText(/^GASTO DE/)).parentElement!);
    expect(tarjeta.getByText(/^↑ 11 % vs\. /)).toBeTruthy(); // 9000 → 10000
    expect(tarjeta.getByText(/^Ahorro: ↑ 11 % vs\. /)).toBeTruthy();
  });

  it("AC: cada aviso lleva a donde se resuelve; los de pedidos, al más antiguo", async () => {
    const avisos = { cobrosRechazados: 2, montoRechazado: 1180, sinTarjeta: true, usuariosInvitados: 1, enDevolucion: { n: 1, pedidoId: 7 }, conReclamo: { n: 1, pedidoId: 8 }, sinCalificar: { n: 3, pedidoId: 9 } };
    montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: { ...panelAdmin, ...avisos } } } });
    expect(await screen.findByText("2 cobros rechazados")).toBeTruthy();
    const destinos = { "Ver facturas": "facturacion", "Registrar tarjeta": "perfil", "Ver devolución": "pedidos/7", "Ver reclamo": "pedidos/8", Calificar: "pedidos/9", "Ver usuarios": "usuarios" };
    for (const [name, destino] of Object.entries(destinos)) expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(`/empresa/${destino}`);
    expect(screen.getByText("3 pedidos entregados sin calificar")).toBeTruthy();
    expect(screen.getByText("Cuéntanos cómo estuvo el servicio. El más antiguo es PED-0009.")).toBeTruthy();
  });

  it("muestra qué parte de las entregas del mes llegó a tiempo, o que no hubo", async () => {
    montarCliente();
    const tarjeta = within((await screen.findByText(/^PUNTUALIDAD DE /)).parentElement!);
    expect(tarjeta.getByText("94 %")).toBeTruthy();
    expect(tarjeta.getByText("de 18 entregas llegaron a tiempo")).toBeTruthy();
    cleanup();
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel({ puntualidad: { entregas: 0, puntualidad: null } }) } } });
    expect(await screen.findByText("Sin entregas ese mes")).toBeTruthy();
  });

  it("En camino dice cuándo llega cada pedido y lleva al mapa", async () => {
    const ahora = new Date().toISOString();
    const enCamino = [{ ...pedidoFalso({ id: 31 }), horaEntregaEstimada: ahora }, { ...pedidoFalso({ id: 32 }), horaEntregaEstimada: "2026-11-20T19:40:00Z" }, { ...pedidoFalso({ id: 33 }), horaEntregaEstimada: null }];
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel({ enCamino }) } } });
    const tabla = within(await screen.findByRole("table", { name: "En camino" }));
    expect(tabla.getByText(`hoy ${hora(ahora)}`)).toBeTruthy();
    expect(tabla.getByText("Vie 20 nov · 15:40")).toBeTruthy();
    expect(tabla.getByText("Por confirmar")).toBeTruthy();
    expect(tabla.getAllByRole("link", { name: "Ver en el mapa" })[0]?.getAttribute("href")).toBe("/empresa/pedidos/31/ruta");
    cleanup();
    montarCliente();
    expect(await screen.findByText("Ningún pedido va en camino ahora.")).toBeTruthy();
  });

  it("CL sin nada pendiente: todo al día", async () => {
    montarCliente();
    expect(await screen.findByText("Todo al día.")).toBeTruthy();
  });

  it("sin próxima recogida lo dice", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { cuerpo: panel({ proximaRecogida: null }) }, "GET /pedidos": { cuerpo: [] } } });
    expect(await screen.findByText("Sin recogidas programadas")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ver plan de ruta" })).toBeNull();
  });

  it("Panel de ADMIN_CLIENTE muestra gasto y ahorro del mes, ocupación, ahorro acumulado y una fila por sucursal", async () => {
    montarAdmin();
    expect(await screen.findByText("Todas las sucursales de Distribuidora Ozama en un vistazo.")).toBeTruthy();
    expect(screen.getByText("En 2 sucursales")).toBeTruthy();
    expect(screen.getByText(/^GASTO DE [A-ZÁÉÍÓÚ]+$/)).toBeTruthy();
    expect(screen.getByText("RD$ 184,320.00")).toBeTruthy();
    expect(screen.getByText("Ahorro: RD$ 41,900.00")).toBeTruthy();
    expect(screen.getByText("77 %")).toBeTruthy();
    expect(within(screen.getByText("AHORRO ACUMULADO (HISTÓRICO)").parentElement!).getByText("Pagaste 23 % menos que enviando solo · 3 pedidos")).toBeTruthy();
    expect(screen.queryByText("USUARIOS")).toBeNull();
    expect(screen.getByRole("link", { name: "+ Nuevo pedido" })).toBeTruthy();
    const tabla = screen.getByRole("table", { name: "Por sucursal" });
    expect(within(tabla).getAllByRole("row")).toHaveLength(4);
    expect(within(tabla).getByText("Av. Máximo Gómez 112")).toBeTruthy();
    expect(within(tabla).getByText("RD$ 92,410.00")).toBeTruthy();
    expect(within(tabla).getByText("RD$ 13,950.00")).toBeTruthy();
    expect(within(tabla).getByRole("columnheader", { name: "Ahorro acumulado" })).toBeTruthy();
    expect(within(tabla).getByText("RD$ 187,450.50")).toBeTruthy();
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

  it("ADMIN_CLIENTE con ?mes pide ese mes y rotula gasto y tabla con su nombre", async () => {
    const elegido = ultimosMeses(12)[8] ?? "";
    const nombre = new Intl.DateTimeFormat("es", { month: "long", timeZone: "America/Santo_Domingo" }).format(new Date(`${elegido}-15T12:00:00`));
    const { fetchMock } = montarAdmin(`/empresa?mes=${elegido}`);
    expect(await screen.findByText(`GASTO DE ${nombre.toUpperCase()}`)).toBeTruthy();
    expect(screen.getByText(`Gasto de ${nombre}`)).toBeTruthy();
    expect(screen.getByText(`Ahorro de ${nombre}`)).toBeTruthy();
    expect(screen.getByText("RD$ 187,450.50")).toBeTruthy(); // el acumulado no depende del mes
    const pedidas = fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes("/panel/empresa"));
    expect(pedidas.at(-1)).toContain(`?mes=${elegido}`);
    await userEvent.click(screen.getByRole("button", { name: "Volver a este mes" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Volver a este mes" })).toBeNull());
  });

  it("CLIENTE ve el gasto del mes y el ahorro acumulado histórico", async () => {
    montarCliente();
    expect(await screen.findByText(/^GASTO DE [A-ZÁÉÍÓÚ]+$/)).toBeTruthy();
    expect(screen.getByText("Ahorro: RD$ 41,900.00")).toBeTruthy();
    expect(screen.getByText("AHORRO ACUMULADO (HISTÓRICO)")).toBeTruthy();
  });

  it("la dona está en la pestaña Pedidos y no en Ingresos", async () => {
    montarCliente();
    expect(await screen.findByText("4 activos ahora")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(screen.queryByText("4 activos ahora")).toBeNull();
    expect(screen.queryByRole("button", { name: "Rutas" })).toBeNull();
  });

  it("error al cargar muestra ErrorAlCargar con 'Reintentar'", async () => {
    const { fetchMock } = montarConApi({ rol: "CLIENTE", ruta: "/empresa", api: { "GET /panel/empresa": { status: 500, cuerpo: { error: "Falló el panel" } }, "GET /pedidos": { cuerpo: [] } } });
    expect(await screen.findByText("Falló el panel")).toBeTruthy();
    const antes = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(antes));
  });
});
