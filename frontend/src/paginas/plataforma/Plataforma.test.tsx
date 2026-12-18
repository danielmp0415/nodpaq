import { describe, expect, it, vi } from "vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CamionOpcion, FacturaPorCobrarDTO, PanelPlataformaDTO, TransportistaDTO } from "../../api/admin";
import type { IncidenciaDTO } from "../../api/incidencias";
import { ultimosMeses } from "../../lib/formato";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { pedidoFalso } from "../../test/pedido";
import { paradaFalsa, rutaFalsa } from "../../test/ruta";

const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const incidencia = (extra: Partial<IncidenciaDTO> = {}): IncidenciaDTO => ({
  id: 12, tipo: { id: 1, nombre: "Avería del camión" }, pedidoId: 3, rutaId: 26, placa: "L-256038", transportista: "Transportes Yaque",
  conductor: { nombre: "Rafael Peña", email: "d.pena@transportesyaque.do" }, paradasPendientes: 5, clientesAfectados: 3,
  detalle: "Se rompió la manguera del radiador.", requiereReasignacion: true, estado: "ABIERTA", creadaEn: hace(35),
  resueltaEn: null, notaResolucion: null, ...extra,
});

const transportista = (extra: Partial<TransportistaDTO> = {}): TransportistaDTO => ({
  id: 7, razonSocial: "Transportes del Cibao", rnc: "1-31-90012-4", contacto: "Julio Almonte", correo: "contacto@transcibao.do",
  provincia: "Santiago", direccion: "Av. Circunvalación 10", estado: "PENDIENTE", camiones: 2, creadoEn: hace(2 * 1440), calificacion: null, ...extra,
});

const panel: PanelPlataformaDTO = {
  pedidosActivos: 48, enRuta: 31, rutasHoy: 12, enCursoHoy: 9, programadasHoy: 3, atrasadasHoy: 0, ocupacionMes: 0.76, ahorroMes: 8400,
  puntualidad: { entregas: 20, puntualidad: 0.9 }, rutasPocoOcupadas: 0,
  ranking: [{ id: 3, nombre: "Transportes Yaque", entregas: 20, puntualidad: 0.9, calificacion: 4.3, puntaje: 0.88 }, { id: 4, nombre: "Fletes Ozama", entregas: 2, puntualidad: 0.5, calificacion: null, puntaje: 0.5 }],
  transportistasPendientes: 3, pendienteMasAntiguo: hace(2 * 1440), reclamosAbiertos: 1, incidenciasAbiertas: 2, ultimaIncidencia: incidencia(), ahorroTotal: 148800,
  rutasConIncidencia: [26], liquidacionesSinCuenta: 2, montoSinCuenta: 12500, transferenciasFallidas: 3, montoFallido: 7300,
  erroresNavegador: 4, ultimoErrorNavegador: { ruta: "/empresa/pedidos/7" },
  comisionMes: 31250, porPagarTransportistas: 87000, porCobrar: 64300, cobrosRechazados: 1, montoRechazado: 5900, cobradoMes: 42000, cobrosMes: 6,
  rutasDeHoy: [rutaFalsa(26, { placa: "L-256038" }), rutaFalsa(29, { placa: "L-301772" })],
  serie: ultimosMeses(12).map((mes, i) => ({ mes, pedidos: i + 1, rutas: i, comision: 1000 * i, cobrado: 500 * i, ahorro: 200 * i, ocupacion: i / 20 })),
  pedidosPorEstado: [{ estado: "ENTREGADO", n: 5 }, { estado: "EN_TRANSITO", n: 2 }],
};

const camion: CamionOpcion = { placa: "L-999111", transportista: "Fletes Ozama", capacidadPesoKg: 8000, capacidadVolumenM3: 32, conductorLibre: { id: 5, nombre: "Luis Mejía" } };

describe("Panel de plataforma", () => {
  it("Panel muestra pendientes, incidencias abiertas, ahorro y rutas de hoy con INCIDENCIA", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: {
      "GET /panel/plataforma": { cuerpo: panel },
    } });
    expect(await screen.findByText("3 transportistas esperan aprobación")).toBeTruthy();
    expect(screen.getByText("El más antiguo se registró hace 2 d.")).toBeTruthy();
    expect(screen.getByText("2 incidencias abiertas")).toBeTruthy();
    expect(screen.getByText("1 reclamo de cliente sin resolver")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver reclamos" }).getAttribute("href")).toBe("/plataforma/reclamos");
    expect(screen.getByText(": Avería del camión.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "R-0026" }).getAttribute("href")).toBe("/plataforma/rutas/26");
    expect(screen.getByText("2 liquidaciones no se pueden pagar")).toBeTruthy();
    expect(screen.getByText("RD$ 12,500.00 a transportistas sin cuenta bancaria.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver liquidaciones" }).getAttribute("href")).toBe("/plataforma/liquidaciones");
    expect(screen.getByText("3 transferencias a transportistas fallaron")).toBeTruthy();
    expect(screen.getByText("RD$ 7,300.00 siguen pendientes; se reintentan el lunes o puedes pagarlas ya.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver fallidas" }).getAttribute("href")).toBe("/plataforma/liquidaciones?vista=fallidas");
    expect(screen.getByText("1 cobro rechazado")).toBeTruthy();
    expect(screen.getByText("4 errores en el navegador en las últimas 24 h")).toBeTruthy();
    expect(screen.getByText("El último, en /empresa/pedidos/7.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver errores" }).getAttribute("href")).toBe("/plataforma/errores");
    expect(screen.getByText("RD$ 5,900.00 que los clientes aún no pagan.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Revisar cobros" }).getAttribute("href")).toBe("/plataforma/cobros");
    expect(screen.getByText("RD$ 31,250.00")).toBeTruthy();
    expect(screen.getByText("RD$ 42,000.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "6 pago(s) procesado(s)" }).getAttribute("href")).toBe("/plataforma/cobros?vista=pagados");
    expect(screen.getByText("RD$ 64,300.00")).toBeTruthy();
    expect(screen.getByText("RD$ 87,000.00")).toBeTruthy();
    expect(screen.getByText("RD$ 148,800.00")).toBeTruthy();
    expect(screen.getByText("76 %")).toBeTruthy();
    expect(screen.getByText("9 en curso · 3 programadas · 0 atrasadas")).toBeTruthy();
    expect(screen.getByText("INCIDENCIA")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Rutas de hoy" })).toBeTruthy();
    expect(screen.getByText("L-301772")).toBeTruthy();
    expect(screen.queryByText(/Actividad reciente/)).toBeNull();
  });

  it("primero lo que hay que hacer; luego hoy, dinero, tendencias y calidad", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: { "GET /panel/plataforma": { cuerpo: panel } } });
    await screen.findByText("Requiere tu atención");
    const titulos = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    const orden = ["Requiere tu atención", "Hoy", "Rutas de hoy", "Dinero", "Tendencias", "Actividad por mes", "Calidad"];
    expect(titulos.filter((t) => orden.includes(t ?? ""))).toEqual(orden);
  });

  it("las rutas de hoy con incidencia o atraso van arriba y las atrasadas se cuentan", async () => {
    const rutasDeHoy = [rutaFalsa(1), rutaFalsa(2, { atrasada: true }), rutaFalsa(3), rutaFalsa(26)];
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: { "GET /panel/plataforma": { cuerpo: { ...panel, rutasDeHoy, atrasadasHoy: 1 } } } });
    const filas = within(await screen.findByRole("table", { name: "Rutas de hoy" })).getAllByRole("row").slice(1);
    expect(filas.map((f) => f.querySelector("td")?.textContent)).toEqual(["R-0002", "R-0026", "R-0001", "R-0003"]);
    expect(screen.getByText("9 en curso · 3 programadas · 1 atrasada")).toBeTruthy();
    expect(screen.getByText("1 ruta de hoy atrasada")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver rutas" }).getAttribute("href")).toBe("/plataforma/rutas");
  });

  it("compara comisión, cobrado y pedidos con el mes anterior", async () => {
    const elegido = ultimosMeses(12)[10] ?? "";
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: `/plataforma?mes=${elegido}`, api: { "GET /panel/plataforma": { cuerpo: panel } } });
    const tarjeta = (await screen.findByText(/^COMISIÓN DE/)).parentElement!;
    expect(within(tarjeta).getByText(/^↑ 11 % vs\. /)).toBeTruthy(); // 9000 → 10000
    expect(screen.getByText(/^Pedidos: ↑ 10 % vs\. /)).toBeTruthy(); // 10 → 11
  });

  it("ocupación y ahorro dicen su mes, y la pestaña Eficiencia los muestra por mes", async () => {
    const elegido = ultimosMeses(12)[10] ?? "";
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: `/plataforma?mes=${elegido}`, api: { "GET /panel/plataforma": { cuerpo: panel } } });
    const ocupacion = (await screen.findByText(/^OCUPACIÓN DE /)).parentElement!;
    expect(within(ocupacion).getByText("76 %")).toBeTruthy();
    const ahorro = screen.getByText(/^AHORRO DE /).parentElement!;
    expect(within(ahorro).getByText("RD$ 8,400.00")).toBeTruthy();
    expect(within(ahorro).getByText(/^↑ 11 % vs\. /)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Eficiencia" }));
    const graficos = screen.getAllByRole("img", { name: /por mes: / }).map((g) => g.getAttribute("aria-label"));
    expect(graficos).toHaveLength(2);
    expect(graficos[0]).toMatch(/^Ocupación por mes: .* 55 %$/);
    expect(graficos[1]).toMatch(/^Ahorro por mes: .* RD\$ 2,200\.00$/);
  });

  it("el mes de la url se pide al backend, rotula las cifras y se puede cambiar y volver", async () => {
    const [, , elegido = "", anterior = ""] = ultimosMeses(12).reverse();
    const nombre = (m: string) => new Intl.DateTimeFormat("es", { month: "long", timeZone: "America/Santo_Domingo" }).format(new Date(`${m}-15T12:00:00`)).toUpperCase();
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: `/plataforma?mes=${elegido}`, api: { "GET /panel/plataforma": { cuerpo: panel } } });
    expect(await screen.findByText(`COMISIÓN DE ${nombre(elegido)}`)).toBeTruthy();
    expect(screen.getByText(`COBRADO EN ${nombre(elegido)}`)).toBeTruthy();
    const pedidas = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes("/panel/plataforma"));
    expect(pedidas().at(-1)).toContain(`?mes=${elegido}`);
    const botones = within(screen.getByRole("group", { name: "Mes" })).getAllByRole("button");
    await userEvent.click(botones[ultimosMeses(12).indexOf(anterior)]);
    expect(await screen.findByText(`COMISIÓN DE ${nombre(anterior)}`)).toBeTruthy();
    expect(pedidas().at(-1)).toContain(`?mes=${anterior}`);
    await userEvent.click(screen.getByRole("button", { name: "Volver a este mes" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Volver a este mes" })).toBeNull());
    expect(pedidas().at(-1)).toContain(`?mes=${ultimosMeses(12).at(-1)}`);
  });

  it("al cambiar de mes se ven las cifras anteriores con su mes hasta que llegan las nuevas, sin perder la pestaña", async () => {
    const [, , elegido = "", anterior = ""] = ultimosMeses(12).reverse();
    const nombre = (m: string) => new Intl.DateTimeFormat("es", { month: "long", timeZone: "America/Santo_Domingo" }).format(new Date(`${m}-15T12:00:00`)).toUpperCase();
    const respuesta: { cuerpo: PanelPlataformaDTO; espera?: Promise<void> } = { cuerpo: panel };
    const { router } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: `/plataforma?mes=${elegido}`, api: { "GET /panel/plataforma": respuesta } });
    expect(await screen.findByText(`COMISIÓN DE ${nombre(elegido)}`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(router.state.location.search).toContain("grafico=ingresos");
    let llegar = () => undefined as void;
    Object.assign(respuesta, { cuerpo: { ...panel, comisionMes: 99999 }, espera: new Promise<void>((r) => { llegar = r; }) });
    await userEvent.click(within(screen.getByRole("group", { name: "Mes" })).getAllByRole("button")[ultimosMeses(12).indexOf(anterior)]);
    expect(screen.queryByText("Cargando…")).toBeNull();
    expect(screen.getByText(`COMISIÓN DE ${nombre(elegido)}`)).toBeTruthy(); // cifras viejas con su propio mes
    expect(screen.getByText("RD$ 31,250.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ingresos" }).getAttribute("aria-pressed")).toBe("true");
    act(() => llegar());
    expect(await screen.findByText(`COMISIÓN DE ${nombre(anterior)}`)).toBeTruthy();
    expect(screen.getByText("RD$ 99,999.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ingresos" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("al recargar cada minuto sigue pidiendo el mes elegido", async () => {
    const elegido = ultimosMeses(12)[8] ?? "";
    vi.useFakeTimers({ shouldAdvanceTime: true }); // antes de montar: el intervalo de 60 s es el falso
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: `/plataforma?mes=${elegido}`, api: { "GET /panel/plataforma": { cuerpo: panel } } });
    await screen.findByText("Requiere tu atención");
    const pedidas = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes("/panel/plataforma"));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await waitFor(() => expect(pedidas().length).toBeGreaterThan(1));
    expect(pedidas().every((u) => u.endsWith(`?mes=${elegido}`))).toBe(true);
  });

  it("Panel lista las calificaciones con la empresa y el transportista", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: {
      "GET /panel/plataforma": { cuerpo: panel },
      "GET /calificaciones": { cuerpo: [{ id: 1, pedidoId: 148, fecha: hace(60), conductor: "Rafael Peña", notaConductor: 2, notaServicio: 3, comentario: null, empresa: "Ferretería Sur", empresaId: 7, transportista: "Transportes Yaque", transportistaId: 3 }] },
    } });
    const tabla = within(await screen.findByRole("table", { name: "Calificaciones de clientes" }));
    expect(screen.getByRole("table", { name: "Calificaciones de clientes" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    expect(tabla.getByText("Empresa")).toBeTruthy();
    const href = (name: string) => tabla.getByRole("link", { name }).getAttribute("href");
    expect(href("PED-0148")).toBe("/plataforma/pedidos/148");
    expect(href("Ferretería Sur")).toBe("/plataforma/empresas/7");
    expect(href("Transportes Yaque")).toBe("/plataforma/aprobaciones/3");
    expect(tabla.getByRole("img", { name: "2 de 5" })).toBeTruthy();
  });

  it("calidad del mes: puntualidad, entregas fallidas, cancelaciones y ranking", async () => {
    const pedidosPorEstado = [{ estado: "ENTREGADO", n: 36 }, { estado: "DEVUELTO", n: 3 }, { estado: "EN_DEVOLUCION", n: 1 }, { estado: "CANCELADO", n: 10 }];
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: { "GET /panel/plataforma": { cuerpo: { ...panel, pedidosPorEstado, rutasPocoOcupadas: 2 } } } });
    const tarjeta = async (rotulo: RegExp) => (await screen.findByText(rotulo)).parentElement!.textContent;
    expect(await tarjeta(/^PUNTUALIDAD DE /)).toContain("90 %20 entregas");
    expect(await tarjeta(/^ENTREGAS FALLIDAS DE /)).toContain("10 %4 de 40 pedidos");
    expect(await tarjeta(/^CANCELACIONES DE /)).toContain("20 %10 de 50 pedidos");
    const tabla = within(screen.getByRole("table", { name: "Ranking de transportistas" }));
    expect(tabla.getAllByRole("cell").map((c) => c.textContent)).toEqual(["1", "Transportes Yaque", "88", "4.3", "90 %", "20", "2", "Fletes Ozama", "50", "—", "50 %", "2"]);
    expect(tabla.getByRole("link", { name: "Transportes Yaque" }).getAttribute("href")).toBe("/plataforma/aprobaciones/3");
    expect(screen.getByText("2 rutas de mañana salen con poca carga")).toBeTruthy();
  });

  it("calidad sin entregas ni pedidos en el mes", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: { "GET /panel/plataforma": { cuerpo: { ...panel, pedidosPorEstado: [], ranking: [], puntualidad: { entregas: 0, puntualidad: null } } } } });
    expect((await screen.findByText(/^CANCELACIONES DE /)).parentElement!.textContent).toContain("—0 de 0");
    expect(screen.getByText(/^Sin entregas en /)).toBeTruthy();
  });

  it("Panel muestra la evolución mensual de las calificaciones por transportista", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: {
      "GET /panel/plataforma": { cuerpo: panel },
      "GET /calificaciones/evolucion": { cuerpo: { meses: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"], transportistas: [
        { id: 3, nombre: "Transportes Yaque", total: 4, conductor: 4.25, servicio: 3.5, porMes: [null, null, null, 2.5, null, 4.5] },
      ] } },
    } });
    const tabla = within(await screen.findByRole("table", { name: "Evolución de calificaciones" }));
    expect(screen.getByRole("table", { name: "Evolución de calificaciones" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    expect(tabla.getAllByRole("columnheader").slice(4).map((th) => th.textContent)).toEqual(["jun", "jul", "ago", "sept", "oct", "nov"]);
    expect(tabla.getAllByRole("cell").map((td) => td.textContent)).toEqual(["Transportes Yaque", "4", "4.3", "3.5", "—", "—", "—", "2.5", "—", "4.5"]);
    expect(tabla.getByRole("link", { name: "Transportes Yaque" }).getAttribute("href")).toBe("/plataforma/aprobaciones/3");
  });

  it("sin calificaciones recientes la evolución lo dice", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: {
      "GET /panel/plataforma": { cuerpo: panel },
      "GET /calificaciones/evolucion": { cuerpo: { meses: [], transportistas: [] } },
    } });
    expect(await screen.findByText("Sin calificaciones en los últimos 6 meses.")).toBeTruthy();
  });

  it("sin pendientes ni incidencias dice que todo está al día", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma", api: {
      "GET /panel/plataforma": { cuerpo: { ...panel, transportistasPendientes: 0, reclamosAbiertos: 0, incidenciasAbiertas: 0, ultimaIncidencia: null, liquidacionesSinCuenta: 0, cobrosRechazados: 0, transferenciasFallidas: 0, erroresNavegador: 0, rutasDeHoy: [] } },
    } });
    expect(await screen.findByText("Todo al día.")).toBeTruthy();
    expect(screen.getByText("No hay rutas hoy.")).toBeTruthy();
  });
});

describe("Cobros", () => {
  const factura = (extra: Partial<FacturaPorCobrarDTO> = {}): FacturaPorCobrarDTO => ({
    id: 1, pedidoId: 148, empresa: "Ferretería Sur", empresaId: 4, total: 5900, estado: "PENDIENTE_PAGO", emitidaEn: hace(3 * 1440), ultimoIntento: hace(1440), ...extra,
  });

  it("muestra primero los rechazados con su total y enlaza al recibo; la otra pestaña, los que se cobran al completar", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/cobros", api: {
      "GET /cobros": { cuerpo: [factura(), factura({ id: 2, pedidoId: 150, empresa: "Colmado Luz", total: 1200, estado: "EMITIDA", ultimoIntento: null })] },
    } });
    expect(await screen.findByText("Ferretería Sur")).toBeTruthy();
    expect(screen.getByText("Total por cobrar a clientes: RD$ 7,100.00, en 2 factura(s).")).toBeTruthy(); // igual que el panel: las dos pestañas
    expect(screen.getByText(/En esta pestaña: RD\$ 5,900.00/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "PED-0148" }).getAttribute("href")).toBe("/plataforma/pedidos/148/recibo");
    expect(screen.getByRole("link", { name: "Ferretería Sur" }).getAttribute("href")).toBe("/plataforma/empresas/4");
    expect(screen.queryByText("Colmado Luz")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Por cobrar al completar (1)" }));
    expect(await screen.findByText("Colmado Luz")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("la búsqueda filtra por empresa; el total de arriba sigue siendo el de todo", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/cobros", api: {
      "GET /cobros": { cuerpo: [factura(), factura({ id: 2, pedidoId: 150, empresa: "Colmado Luz", total: 1200 })] },
    } });
    expect(await screen.findByRole("button", { name: "Rechazados (2)" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar empresa"), "colmado");
    expect(screen.getByRole("button", { name: "Rechazados (1)" })).toBeTruthy();
    expect(screen.queryByText("Ferretería Sur")).toBeNull();
    expect(screen.getByText("Total por cobrar a clientes: RD$ 7,100.00, en 2 factura(s).")).toBeTruthy();
  });

  it("la pestaña Pagados muestra los cobros procesados con su fecha y no suman al total por cobrar; la búsqueda también los filtra", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/cobros", api: {
      "GET /cobros": { cuerpo: [factura(), factura({ id: 2, pedidoId: 150, empresa: "Colmado Luz", total: 1200, estado: "PAGADA" }), factura({ id: 3, pedidoId: 151, empresa: "Ferretería Sur", total: 800, estado: "PAGADA" })] },
    } });
    expect(await screen.findByText("Total por cobrar a clientes: RD$ 5,900.00, en 1 factura(s).")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pagados (2)" }));
    expect(screen.getByRole("columnheader", { name: "Pagada" })).toBeTruthy();
    expect(screen.getByText(/En esta pestaña: RD\$ 2,000.00/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar empresa"), "colmado");
    expect(screen.getByRole("button", { name: "Pagados (1)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "PED-0150" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "PED-0151" })).toBeNull();
  });

  it("el filtro de fechas usa la emisión (o el pago, en Pagados); ?vista=pagados abre esa pestaña", async () => {
    const dia = (d: string) => `${d}T15:00:00.000Z`;
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/cobros?vista=pagados", api: { "GET /cobros": { cuerpo: [
      factura({ emitidaEn: dia("2026-03-01") }),
      factura({ id: 2, pedidoId: 150, estado: "PAGADA", emitidaEn: dia("2026-01-10"), ultimoIntento: dia("2026-03-05") }),
      factura({ id: 3, pedidoId: 151, estado: "PAGADA", emitidaEn: dia("2026-03-02"), ultimoIntento: dia("2026-04-02") }),
    ] } } });
    expect(await screen.findByRole("columnheader", { name: "Pagada" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Desde"), "2026-03-01");
    await userEvent.type(screen.getByLabelText("Hasta"), "2026-03-31");
    expect(screen.getByRole("button", { name: "Pagados (1)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "PED-0150" })).toBeTruthy(); // pagada en marzo aunque emitida en enero
    expect(screen.getByRole("button", { name: "Rechazados (1)" })).toBeTruthy();
  });

  it("sin facturas lo dice", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/cobros", api: { "GET /cobros": { cuerpo: [] } } });
    expect(await screen.findByText("No hay facturas en este estado.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rechazados (0)" })).toBeTruthy();
  });
});

describe("Errores del navegador", () => {
  it("lista los errores con su tipo, página y cuenta; el stack se despliega", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/errores", api: { "GET /errores-cliente": { cuerpo: [
      { id: 2, fecha: hace(10), tipo: "render", mensaje: "Cannot read properties of undefined", ruta: "/empresa/pedidos/7", stack: "TypeError at Mapa (index-a1.js:1:2)", cuenta: "cliente:4" },
      { id: 1, fecha: hace(90), tipo: "promesa", mensaje: "Failed to fetch", ruta: "/login", stack: null, cuenta: null },
    ] } } });
    const tabla = within(await screen.findByRole("table", { name: "Errores del navegador" }));
    expect(tabla.getByText("Página rota")).toBeTruthy();
    expect(tabla.getByText("cliente:4")).toBeTruthy();
    expect(tabla.getByText("Sin sesión")).toBeTruthy();
    expect(tabla.getAllByText("Stack")).toHaveLength(1);
    expect(tabla.getByText("TypeError at Mapa (index-a1.js:1:2)")).toBeTruthy();
  });

  it("muestra 15 por página y pasa a la siguiente", async () => {
    const errores = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, fecha: hace(i), tipo: "error", mensaje: `Fallo ${i + 1}`, ruta: "/", stack: null, cuenta: null }));
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/errores", api: { "GET /errores-cliente": { cuerpo: errores } } });
    const tabla = within(await screen.findByRole("table", { name: "Errores del navegador" }));
    expect(tabla.getAllByRole("row")).toHaveLength(16); // cabecera + 15
    expect(screen.getByText("Mostrando 1–15 de 16")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(within(screen.getByRole("table", { name: "Errores del navegador" })).getByText("Fallo 16")).toBeTruthy();
  });

  it("sin errores lo dice", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/errores", api: { "GET /errores-cliente": { cuerpo: [] } } });
    expect(await screen.findByText("No hay errores reportados.")).toBeTruthy();
  });
});

describe("Aprobaciones", () => {
  const usuarios = { "GET /admin/transportistas/7/usuarios": { cuerpo: [
    { id: 1, nombre: "Ana Duarte", email: "ana@cibao.do", telefono: null, rol: "ADMIN_TRANSPORTISTA", activo: true, bloqueado: false },
    { id: 2, nombre: "Rafael Peña", email: "rafael@cibao.do", telefono: null, rol: "CONDUCTOR", activo: false, bloqueado: true },
  ] },
    "GET /admin/transportistas/7/camiones": { cuerpo: [{ placa: "L-123456", capacidadPesoKg: 9000, capacidadVolumenM3: 30, costoPorKm: 55, modelo: "carga", color: "#7A1F2B" }] },
  };
  const api = { "GET /admin/transportistas": { cuerpo: [transportista()] }, ...usuarios };

  it("Aprobaciones lista pendientes y abre el detalle A3", async () => {
    const { router } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones", api });
    expect(await screen.findByText("Transportes del Cibao")).toBeTruthy();
    expect(screen.getByText("1-31-90012-4")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy(); // sin calificaciones
    await userEvent.click(screen.getByRole("link", { name: "Revisar" }));
    expect(router.state.location.pathname).toBe("/plataforma/aprobaciones/7");
    expect(await screen.findByRole("heading", { name: "Transportes del Cibao" })).toBeTruthy();
    expect(screen.getByText("Persona de contacto")).toBeTruthy();
    expect(screen.getByText(/Revisa los datos antes de aprobar/)).toBeTruthy();
    expect(screen.getByText(/Al aprobar, enviamos/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "L-123456" })).toBeTruthy(); // sus camiones, solo lectura
    expect(screen.queryByRole("button", { name: "Editar L-123456" })).toBeNull();
  });

  it("Aprobaciones muestra la calificación promedio del transportista", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones", api: { "GET /admin/transportistas": { cuerpo: [transportista({ calificacion: 4.25 })] } } });
    expect(await screen.findByText("★ 4.3")).toBeTruthy();
  });

  it("la búsqueda filtra por nombre, RNC o contacto sin importar tildes, y los contadores la siguen", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones", api: { "GET /admin/transportistas": { cuerpo: [transportista(), transportista({ id: 8, razonSocial: "Fletes Ozama", rnc: "1-01-00008-1" })] } } });
    expect(await screen.findByRole("button", { name: "Pendientes (2)" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar transportista"), "ozamá");
    expect(screen.getByRole("button", { name: "Pendientes (1)" })).toBeTruthy();
    expect(screen.queryByText("Transportes del Cibao")).toBeNull();
    expect(screen.getByText("Fletes Ozama")).toBeTruthy();
  });

  it("las pestañas cuentan cada estado; cambiar filtra y avisa si no hay filas", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones", api: { "GET /admin/transportistas": { cuerpo: [transportista(), transportista({ id: 8, razonSocial: "Fletes Ozama", estado: "APROBADO" })] } } });
    expect(await screen.findByRole("button", { name: "Pendientes (1)" })).toBeTruthy();
    expect(screen.queryByText("Fletes Ozama")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Aprobados (1)" }));
    expect(await screen.findByText("Fletes Ozama")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver" })).toBeTruthy(); // ya revisado: no hay nada que revisar
    await userEvent.click(screen.getByRole("button", { name: "Rechazados (0)" }));
    expect(await screen.findByText("No hay transportistas en este estado.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rechazados (0)" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("un aprobado se suspende tras confirmar; si tiene rutas sin completar se muestra el motivo", async () => {
    const aprobado = { "GET /admin/transportistas": { cuerpo: [transportista({ estado: "APROBADO" })] }, ...usuarios };
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: {
      ...aprobado, "PATCH /admin/transportistas/7/suspension": { status: 409, cuerpo: { error: "Tiene rutas sin completar; espera a que terminen o reasígnalas antes de suspenderlo" } },
    } });
    expect(await screen.findByText("APROBADO")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Suspender" }));
    const modal = within(screen.getByRole("dialog", { name: "Suspender transportista" }));
    expect(modal.getByText(/liquidaciones pendientes se le siguen pagando/)).toBeTruthy();
    await userEvent.click(modal.getByRole("button", { name: "Suspender" }));
    expect(await modal.findByText(/Tiene rutas sin completar/)).toBeTruthy();
    expect(cuerpos(fetchMock, "/admin/transportistas/7/suspension")).toEqual([{ suspendido: true }]);
  });

  it("un suspendido se reactiva sin confirmación y aparece en la pestaña Suspendidos", async () => {
    const lista = { "GET /admin/transportistas": { cuerpo: [transportista({ estado: "SUSPENDIDO" })] }, ...usuarios };
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { ...lista, "PATCH /admin/transportistas/7/suspension": { status: 204 } } });
    expect(await screen.findByText("SUSPENDIDO")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Reactivar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/transportistas/7/suspension")).toEqual([{ suspendido: false }]));
    expect(await screen.findByText("Transportes del Cibao fue reactivado")).toBeTruthy();
    cleanup();
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones", api: lista });
    await userEvent.click(await screen.findByRole("button", { name: "Suspendidos (1)" }));
    expect(screen.getByText("Transportes del Cibao")).toBeTruthy();
  });

  it("A3: Aprobar llama a PATCH con APROBADO y vuelve a la lista", async () => {
    const { router, fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { ...api, "PATCH /admin/transportistas/7": { status: 204 } } });
    await userEvent.click(await screen.findByRole("button", { name: "Aprobar cuenta" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/plataforma/aprobaciones"));
    expect(cuerpos(fetchMock, "/admin/transportistas/7")).toEqual([{ estado: "APROBADO" }]);
    expect(await screen.findByText("Cuenta aprobada")).toBeTruthy();
  });

  it("A3: Rechazar pide confirmación y luego envía RECHAZADO", async () => {
    const { router, fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { ...api, "PATCH /admin/transportistas/7": { status: 204 } } });
    await userEvent.click(await screen.findByRole("button", { name: "Rechazar" }));
    expect(cuerpos(fetchMock, "/admin/transportistas/7")).toEqual([]);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Confirmar rechazo" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/plataforma/aprobaciones"));
    expect(cuerpos(fetchMock, "/admin/transportistas/7")).toEqual([{ estado: "RECHAZADO" }]);
  });

  it("A3: un 409 se muestra y no se sale de la página; una cuenta ya revisada no tiene botones", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { ...api, "PATCH /admin/transportistas/7": { status: 409, cuerpo: { error: "El transportista ya fue revisado" } } } });
    await userEvent.click(await screen.findByRole("button", { name: "Aprobar cuenta" }));
    expect((await screen.findByRole("alert")).textContent).toBe("El transportista ya fue revisado");
  });

  it("A3: una cuenta aprobada no tiene botones ni textos de solicitud y muestra sus usuarios", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { "GET /admin/transportistas": { cuerpo: [transportista({ estado: "APROBADO" })] }, ...usuarios } });
    expect(await screen.findByText("APROBADO")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aprobar cuenta" })).toBeNull();
    expect(screen.getByText(/^Registrado el /)).toBeTruthy();
    expect(screen.queryByText(/Revisa los datos antes de aprobar/)).toBeNull();
    expect(screen.queryByText(/Al aprobar, enviamos/)).toBeNull();
    const tabla = within(screen.getByRole("table", { name: "Usuarios del transportista" }));
    expect(tabla.getAllByRole("row").slice(1).map((f) => f.textContent)).toEqual(["Ana Duarteana@cibao.doAdministradorACTIVOBloquear", "Rafael Peñarafael@cibao.doConductorBLOQUEADOActivar"]);
  });

  it("A3: la plataforma bloquea a un usuario del transportista tras confirmar", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: {
      "GET /admin/transportistas": { cuerpo: [transportista({ estado: "APROBADO" })] }, ...usuarios, "PATCH /admin/transportistas/7/usuarios/1": { status: 204 },
    } });
    const tabla = within(await screen.findByRole("table", { name: "Usuarios del transportista" }));
    await userEvent.click(tabla.getByRole("button", { name: "Bloquear" }));
    const modal = within(await screen.findByRole("dialog", { name: "Bloquear usuario" }));
    expect(modal.getByText(/su transportista no podrá reactivarlo/)).toBeTruthy();
    await userEvent.click(modal.getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/transportistas/7/usuarios/1")).toEqual([{ activo: false }]));
  });

  it("A3: mientras se envía, Aprobar y Rechazar quedan deshabilitados", async () => {
    let soltar: () => void = () => undefined;
    const espera = new Promise<void>((res) => { soltar = res; });
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/7", api: { ...api, "PATCH /admin/transportistas/7": { status: 204, espera } } });
    await userEvent.click(await screen.findByRole("button", { name: "Aprobar cuenta" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Rechazar" }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Enviando…" }).disabled).toBe(true);
    soltar();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Enviando…" })).toBeNull());
  });

  it("A3: id inexistente", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/aprobaciones/99", api: { ...api, "GET /admin/transportistas/99/usuarios": { status: 404, cuerpo: { error: "Transportista no encontrado" } } } });
    expect(await screen.findByText("Transportista no encontrado")).toBeTruthy();
  });
});

describe("Pedidos y rutas de plataforma", () => {
  it("Pedidos muestra la sucursal y quién creó, sin '+ Nuevo pedido', y abre el detalle", async () => {
    const { router } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos", api: {
      "GET /pedidos": { cuerpo: [pedidoFalso()] }, "GET /pedidos/148": { cuerpo: pedidoFalso() },
    } });
    expect(await screen.findByText("Santiago")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.queryByText("+ Nuevo pedido")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Acciones de PED-0148" }));
    await userEvent.click(screen.getByRole("link", { name: "Ver resumen" }));
    expect(router.state.location.pathname).toBe("/plataforma/pedidos/148");
    expect(await screen.findByRole("heading", { name: "PED-0148" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Plan de ruta" }).getAttribute("href")).toBe("/plataforma/pedidos/148/ruta");
  });

  it("el detalle de un pedido enlaza a su ruta y a su transportista", async () => {
    const pedido = pedidoFalso({ transporte: { placa: "L-284519", conductor: "Pedro Gómez", transportista: { id: 7, nombre: "Transportes Cibao" } } });
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos/148", api: { "GET /pedidos/148": { cuerpo: pedido } } });
    expect((await screen.findByRole("link", { name: "Transportes Cibao" })).getAttribute("href")).toBe("/plataforma/aprobaciones/7");
    expect(screen.getByRole("link", { name: "R-0034" }).getAttribute("href")).toBe("/plataforma/rutas/34");
    expect(screen.getByText("Pedro Gómez")).toBeTruthy();
  });

  it("Pedidos de plataforma muestra la columna Ruta", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos", api: { "GET /pedidos": { cuerpo: [pedidoFalso()] } } });
    expect(await screen.findByText("R-0034")).toBeTruthy();
  });

  it("Rutas lista todas y el detalle vuelve a /plataforma/rutas", async () => {
    const r = rutaFalsa(26, { transportista: { id: 7, nombre: "Transportes Cibao" } });
    const { router } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas", api: { "GET /rutas": { cuerpo: [r] }, "GET /incidencias": { cuerpo: [] } } });
    expect((await screen.findByRole("link", { name: "Transportes Cibao" })).getAttribute("href")).toBe("/plataforma/aprobaciones/7");
    await userEvent.click(screen.getByRole("link", { name: "Ver ruta" }));
    expect(router.state.location.pathname).toBe("/plataforma/rutas/26");
    expect((await screen.findByRole("link", { name: "Volver a rutas" })).getAttribute("href")).toBe("/plataforma/rutas");
  });

  it("Rutas y detalle de plataforma muestran INCIDENCIA en la ruta con incidencia abierta", async () => {
    const api = { "GET /rutas": { cuerpo: [rutaFalsa(26), rutaFalsa(27)] }, "GET /incidencias": { cuerpo: [incidencia()] } };
    const lista = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas", api });
    expect(await screen.findByText("INCIDENCIA")).toBeTruthy();
    expect(screen.getAllByText("EN CURSO")).toHaveLength(1);
    expect(lista.fetchMock.mock.calls.some(([u]) => u.endsWith("/incidencias?abiertas=true"))).toBe(true);
    cleanup();
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas/26", api });
    expect(await screen.findByText("INCIDENCIA")).toBeTruthy();
  });

  it("el detalle de una ruta enlaza al transportista, al pedido y a la empresa de cada parada", async () => {
    const r = rutaFalsa(26, { transportista: { id: 7, nombre: "Transportes Cibao" }, paradas: [paradaFalsa(0, ["RECOGIDA", 140], { empresaId: 4 })] });
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas/26", api: { "GET /rutas": { cuerpo: [r] }, "GET /incidencias": { cuerpo: [] } } });
    expect((await screen.findByRole("link", { name: "Transportes Cibao" })).getAttribute("href")).toBe("/plataforma/aprobaciones/7");
    const paradas = within(screen.getByRole("table", { name: "Paradas" }));
    expect(paradas.getByRole("link", { name: "PED-0140" }).getAttribute("href")).toBe("/plataforma/pedidos/140");
    expect(paradas.getByRole("link", { name: "Empresa 140" }).getAttribute("href")).toBe("/plataforma/empresas/4");
  });

  it("Rutas de plataforma también lista las COMPLETADA", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas", api: { "GET /rutas": { cuerpo: [rutaFalsa(26), { ...rutaFalsa(27), estadoOperativo: "COMPLETADA" }] }, "GET /incidencias": { cuerpo: [] } } });
    expect(await screen.findByText("R-0027")).toBeTruthy();
  });
});

describe("Incidencias de plataforma", () => {
  it("pagina la lista de 10 en 10", async () => {
    const muchas = Array.from({ length: 12 }, (_, n) => incidencia({ id: n + 1 }));
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: { "GET /incidencias": { cuerpo: muchas } } });
    expect(await screen.findByText("Mostrando 1–10 de 12")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /INC-0011/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByRole("button", { name: /INC-0011/ })).toBeTruthy();
    expect(screen.getByText("12 abiertas · 0 resueltas este mes")).toBeTruthy(); // la cuenta es de todas, no de la página
  });


  const lista = [incidencia(), incidencia({ id: 11, tipo: { id: 2, nombre: "Cliente ausente" }, rutaId: 30, estado: "RESUELTA", resueltaEn: hace(60) })];
  const api = { "GET /incidencias": { cuerpo: lista } };

  it("Incidencias: al elegir una se ve su detalle; Marcar resuelta la pasa a RESUELTA", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: {
      ...api, "PATCH /incidencias/12": { cuerpo: incidencia({ estado: "RESUELTA", notaResolucion: "Todo bien", resueltaEn: hace(0) }) },
    } });
    expect(await screen.findByText("1 abiertas · 1 resueltas este mes")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "INC-0012 · Avería del camión" })).toBeTruthy(); // la primera ya viene elegida
    await userEvent.click(screen.getByRole("button", { name: /INC-0011/ }));
    expect(screen.getByRole("heading", { name: "INC-0011 · Cliente ausente" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /INC-0012/ }));
    expect(screen.getByText("Se rompió la manguera del radiador.")).toBeTruthy();
    expect(screen.getByText("3 · ya recibieron un correo")).toBeTruthy();
    expect(screen.getByText(/d\.pena@transportesyaque\.do/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Marcar resuelta" }));
    await userEvent.type(screen.getByLabelText("Nota de resolución (opcional)"), "Todo bien");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Marcar resuelta" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cuerpos(fetchMock, "/incidencias/12")).toEqual([{ resuelta: true, nota: "Todo bien" }]);
    expect(screen.queryByRole("button", { name: "Reasignar pedidos" })).toBeNull();
    expect(screen.getByText("0 abiertas · 2 resueltas este mes")).toBeTruthy();
    expect(screen.getByText("Incidencia resuelta")).toBeTruthy();
  });

  it("Reasignar pedidos lista camiones, confirma y muestra la placa nueva en el detalle", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: {
      ...api, "GET /incidencias/12/camiones": { cuerpo: [camion] },
      "POST /incidencias/12/reasignar": { cuerpo: incidencia({ estado: "EN_PROCESO", placa: "L-999111" }) },
    } });
    await userEvent.click(await screen.findByRole("button", { name: /INC-0012/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reasignar pedidos" }));
    const dialogo = await screen.findByRole("dialog");
    expect(await within(dialogo).findByText(/Luis Mejía/)).toBeTruthy();
    expect((within(dialogo).getByRole<HTMLButtonElement>("button", { name: "Confirmar" })).disabled).toBe(true);
    await userEvent.click(within(dialogo).getByRole("radio"));
    await userEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cuerpos(fetchMock, "/incidencias/12/reasignar")).toEqual([{ placa: "L-999111" }]);
    expect(screen.getByText(/· L-999111/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "R-0026" }).getAttribute("href")).toBe("/plataforma/rutas/26");
    expect(screen.getAllByText("EN PROCESO").length).toBeGreaterThan(0);
    expect(screen.getByText("Pedidos reasignados")).toBeTruthy();
  });

  it("si falla la carga de camiones se puede reintentar", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: {
      ...api, "GET /incidencias/12/camiones": { status: 500, cuerpo: { error: "Sin conexión" } },
    } });
    await userEvent.click(await screen.findByRole("button", { name: /INC-0012/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reasignar pedidos" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sin conexión");
    const antes = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(antes));
  });

  it("Reasignar sin camiones disponibles muestra el aviso y no deja confirmar", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: { ...api, "GET /incidencias/12/camiones": { cuerpo: [] } } });
    await userEvent.click(await screen.findByRole("button", { name: /INC-0012/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reasignar pedidos" }));
    expect(await screen.findByText("No hay camiones libres con capacidad para esa fecha")).toBeTruthy();
    expect((screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar" })).disabled).toBe(true);
  });

  it("un error de reasignación se muestra tal cual", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: {
      ...api, "GET /incidencias/12/camiones": { cuerpo: [camion] },
      "POST /incidencias/12/reasignar": { status: 409, cuerpo: { error: "La incidencia ya fue reasignada o resuelta" } },
    } });
    await userEvent.click(await screen.findByRole("button", { name: /INC-0012/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reasignar pedidos" }));
    await userEvent.click(await screen.findByRole("radio"));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("La incidencia ya fue reasignada o resuelta");
  });

  it("sin incidencias muestra el estado vacío", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/incidencias", api: { "GET /incidencias": { cuerpo: [] } } });
    expect(await screen.findByText("No hay incidencias.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Incidencias" })).toBeTruthy();
  });
});
