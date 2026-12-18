import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LiquidacionDTO } from "../../api/liquidaciones";
import type { PerfilDTO } from "../../api/tipos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { serieGanancias } from "../transportista/Ganancias";

const liq = ({ id, nombre, neto }: { id: number; nombre: string; neto: number }, extra: Partial<LiquidacionDTO> = {}): LiquidacionDTO => ({
  id, rutaId: id, fechaRuta: "2026-11-20T13:00:00.000Z", placa: `L-${id}`, transportista: { id, nombre, tieneCuenta: true },
  bruto: neto / 0.9, comision: neto / 9, neto, estado: "PENDIENTE", fecha: null, referencia: null, fallo: null, ...extra,
});
const duarte = liq({ id: 1, nombre: "Transportes Duarte", neto: 9000 });
const sur = liq({ id: 2, nombre: "Carga Express del Sur", neto: 4500 });
const sinCuenta = liq({ id: 3, nombre: "TransVega", neto: 1000 }, { transportista: { id: 3, nombre: "TransVega", tieneCuenta: false } });
const ok = { cuerpo: { pagadas: 1, total: 4500, sinCuenta: [], fallidas: [] } };

const montar = (api: Parameters<typeof montarConApi>[0]["api"]) =>
  montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/liquidaciones", api: { "GET /liquidaciones": { cuerpo: [duarte, sur, sinCuenta] }, ...api } });

describe("Liquidaciones (plataforma)", () => {
  it("paga solo las elegidas, previa confirmación; las sin cuenta no se pueden elegir", async () => {
    const { fetchMock } = montar({ "POST /liquidaciones/pagar": ok });
    expect(await screen.findByText("SIN CUENTA BANCARIA")).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Pagar R-0003 de TransVega" }).disabled).toBe(true);
    expect(screen.getByRole("link", { name: "R-0003" }).getAttribute("href")).toBe("/plataforma/rutas/3");
    expect(screen.getByRole("link", { name: "TransVega" }).getAttribute("href")).toBe("/plataforma/aprobaciones/3");
    const seleccionadas = screen.getByRole<HTMLButtonElement>("button", { name: "Pagar seleccionadas (0)" });
    expect(seleccionadas.disabled).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "Pagar R-0002 de Carga Express del Sur" }));
    await userEvent.click(screen.getByRole("button", { name: "Pagar seleccionadas (1)" }));
    const modal = screen.getByRole("dialog", { name: "Confirmar pago" });
    expect(within(modal).getByText(/Vas a transferir RD\$ 4,500.00 a 1 transportista/)).toBeTruthy();
    await userEvent.click(within(modal).getByRole("button", { name: "Transferir" }));
    expect(await screen.findByText("Pagamos 1 liquidación(es) por RD$ 4,500.00")).toBeTruthy();
    expect(cuerpos(fetchMock, "/liquidaciones/pagar")).toEqual([{ ids: [2] }]);
  });

  it("«Pagar todas» manda las que confirmó, suma solo las que tienen cuenta y avisa de las que quedaron", async () => {
    const { fetchMock } = montar({ "POST /liquidaciones/pagar": { cuerpo: { pagadas: 2, total: 13500, sinCuenta: ["TransVega"], fallidas: ["X"] } } });
    await userEvent.click(await screen.findByRole("button", { name: "Pagar todas · RD$ 13,500.00" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Transferir" }));
    expect(await screen.findByText(/Pagamos 2 liquidación\(es\) por RD\$ 13,500.00 · sin cuenta bancaria: TransVega · falló la transferencia: X/)).toBeTruthy();
    expect(cuerpos(fetchMock, "/liquidaciones/pagar")).toEqual([{ ids: [1, 2] }]);
  });

  it("cancelar no paga; un error se muestra en el modal; la pestaña Pagadas lista sin casillas", async () => {
    const { fetchMock } = montar({
      "POST /liquidaciones/pagar": { status: 500, cuerpo: { error: "Falló la base de datos" } },
      "GET /liquidaciones": { cuerpo: [duarte, sur, liq({ id: 4, nombre: "Fletes", neto: 100 }, { estado: "PAGADA", fecha: "2026-11-24T12:00:00.000Z" })] },
    });
    await userEvent.click(await screen.findByRole("button", { name: /Pagar todas/ }));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(cuerpos(fetchMock, "/liquidaciones/pagar")).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: /Pagar todas/ }));
    await userEvent.click(screen.getByRole("button", { name: "Transferir" }));
    expect(await within(screen.getByRole("dialog")).findByText("Falló la base de datos")).toBeTruthy();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Pagadas (1)" }));
    await waitFor(() => expect(screen.queryByRole("checkbox")).toBeNull());
    expect(screen.getByRole("table", { name: "Liquidaciones" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
  });

  it("una transferencia fallida se marca con su motivo y la pestaña Fallidas (abierta desde el panel) deja reintentarla", async () => {
    const fallida = liq({ id: 5, nombre: "Fletes Ozama", neto: 2000 }, { fallo: { fecha: "2026-12-14T12:00:00.000Z", motivo: "La pasarela rechazó la transferencia (ref. NO)" } });
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/liquidaciones?vista=fallidas", api: {
      "GET /liquidaciones": { cuerpo: [duarte, fallida] }, "POST /liquidaciones/pagar": ok,
    } });
    expect(await screen.findByText("TRANSFERENCIA FALLIDA")).toBeTruthy();
    expect(screen.getByText(/La pasarela rechazó la transferencia \(ref\. NO\)/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fallidas (1)" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Transportes Duarte")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Pagar todas/ }));
    await userEvent.click(screen.getByRole("button", { name: "Transferir" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/liquidaciones/pagar")).toEqual([{ ids: [5] }]));
  });

  it("la búsqueda filtra por transportista o placa", async () => {
    montar({});
    expect(await screen.findByRole("button", { name: "Pendientes (3)" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar transportista"), "duarte");
    expect(screen.getByRole("button", { name: "Pendientes (1)" })).toBeTruthy();
    expect(screen.queryByText("TransVega")).toBeNull();
    await userEvent.clear(screen.getByLabelText("Buscar transportista"));
    await userEvent.type(screen.getByLabelText("Buscar transportista"), "L-2");
    expect(screen.getByText("Carga Express del Sur")).toBeTruthy();
    expect(screen.queryByText("Transportes Duarte")).toBeNull();
  });

  it("las pestañas cuentan cada estado con una sola consulta", async () => {
    const { fetchMock } = montar({ "GET /liquidaciones": { cuerpo: [duarte, sur, liq({ id: 4, nombre: "Fletes", neto: 100 }, { estado: "PAGADA", fecha: "2026-11-24T12:00:00.000Z" })] } });
    expect(await screen.findByRole("button", { name: "Pendientes (2)" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pagadas (1)" }));
    expect(await screen.findByText("Fletes")).toBeTruthy();
    expect(screen.queryByText("Transportes Duarte")).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/liquidaciones"))).toHaveLength(1);
  });

  it("sin pendientes lo dice y no deja pagar", async () => {
    montar({ "GET /liquidaciones": { cuerpo: [] } });
    expect(await screen.findByText("No hay liquidaciones.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Pagar todas/ }).disabled).toBe(true);
  });
});

const org = (cuenta: boolean): PerfilDTO["organizacion"] => ({
  tipo: "TRANSPORTISTA", id: 1, nombre: "Transportes Duarte", rnc: "1", contacto: null, correo: null, estado: "APROBADO",
  cuentaBancaria: cuenta ? { banco: "Banreservas", tipo: "AHORROS", titular: "T", ultimos4: "4567" } : null,
});

describe("Ganancias (transportista)", () => {
  it("suma lo por cobrar y lo pagado este mes; con cuenta no hay aviso", async () => {
    const pagada = { ...sur, estado: "PAGADA" as const, fecha: new Date().toISOString() };
    const vieja = { ...sinCuenta, estado: "PAGADA" as const, fecha: "2025-01-15T14:00:00.000Z" };
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/ganancias", perfil: { organizacion: org(true) }, api: { "GET /liquidaciones": { cuerpo: [duarte, pagada, vieja] }, "GET /rutas": { cuerpo: [] } } });
    const porCobrar = (await screen.findByText("POR COBRAR (AHORA)")).parentElement as HTMLElement;
    expect(within(porCobrar).getByText("RD$ 9,000.00")).toBeTruthy();
    expect(within(screen.getByText(/^PAGADO EN/).parentElement as HTMLElement).getByText("RD$ 4,500.00")).toBeTruthy();
    expect(screen.queryByText(/Sin cuenta bancaria no te podemos pagar/)).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Transportista" })).toBeNull();
  });

  it("sin cuenta bancaria avisa y enlaza al perfil", async () => {
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/ganancias", perfil: { organizacion: org(false) }, api: { "GET /liquidaciones": { cuerpo: [] }, "GET /rutas": { cuerpo: [] } } });
    expect(await screen.findByText(/Sin cuenta bancaria no te podemos pagar/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Regístrala en tu perfil" }).getAttribute("href")).toBe("/transportista/perfil");
  });

  it("con ?mes suma y lista solo lo pagado ese mes, más las pendientes", async () => {
    const oct = { ...sur, id: 4, rutaId: 4, estado: "PAGADA" as const, fecha: "2026-10-15T14:00:00.000Z" };
    const nov = { ...sinCuenta, id: 5, rutaId: 5, estado: "PAGADA" as const, fecha: "2026-11-15T14:00:00.000Z" };
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/ganancias?mes=2026-10", perfil: { organizacion: org(true) }, api: { "GET /liquidaciones": { cuerpo: [duarte, oct, nov] }, "GET /rutas": { cuerpo: [] } } });
    const pagado = (await screen.findByText("PAGADO EN OCTUBRE")).parentElement as HTMLElement;
    expect(within(pagado).getByText("RD$ 4,500.00")).toBeTruthy();
    expect(screen.getByText(/R-0004/)).toBeTruthy();
    expect(screen.getByText(/R-0001/)).toBeTruthy();
    expect(screen.queryByText(/R-0005/)).toBeNull();
  });
});

describe("Ganancias: estimado en rutas activas", () => {
  it("suma el neto estimado de las rutas, aparte de lo por cobrar", async () => {
    const rutas = [{ netoEstimado: 1000 }, { netoEstimado: 500.5 }, { netoEstimado: null }];
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/ganancias", perfil: { organizacion: org(true) }, api: { "GET /liquidaciones": { cuerpo: [duarte] }, "GET /rutas": { cuerpo: rutas } } });
    const estimado = (await screen.findByText("ESTIMADO EN RUTAS ACTIVAS")).parentElement as HTMLElement;
    expect(within(estimado).getByText("RD$ 1,500.50")).toBeTruthy();
    expect(within(screen.getByText("POR COBRAR (AHORA)").parentElement as HTMLElement).getByText("RD$ 9,000.00")).toBeTruthy();
  });
});

describe("serieGanancias", () => {
  it("12 meses con ceros; Ingresos excluye las pendientes", () => {
    const hoy = new Date().toISOString();
    const serie = serieGanancias([duarte, { ...sur, estado: "PAGADA" as const, fecha: hoy, fechaRuta: hoy }]);
    expect(serie).toHaveLength(12);
    expect(serie[11]).toMatchObject({ rutas: 1, ingresos: 4500 });
    expect(serie[0]).toMatchObject({ rutas: 0, ingresos: 0 });
  });
});
