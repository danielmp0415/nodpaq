import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Conductor } from "../../api/conductores";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { diaLocal } from "../../lib/formato";

const ahora = "2026-11-20T15:00:00.000Z"; // mediodía en Santo Domingo: "hoy" no depende de la hora real
const conductor = (extra: Partial<Conductor>): Conductor => ({
  id: 1, nombre: "Rafael Peña", cedula: "001-1234567-8", licencia: "LIC-001", vencimientoLicencia: "2028-05-01", estadoLicencia: "VIGENTE", usuario: { email: "rafael@ejemplo.com", telefono: null, activo: true }, rutaActual: null, calificacion: null, ...extra,
});
const conductores = [
  conductor({ rutaActual: { id: 26, placa: "L-256038", fechaSalida: ahora, estadoOperativo: "EN_CURSO" } }),
  conductor({ id: 2, nombre: "Pedro Báez", usuario: null, rutaActual: { id: 29, placa: "L-301772", fechaSalida: "2027-01-13T14:00:00Z", estadoOperativo: "PROGRAMADA" } }),
  conductor({ id: 3, nombre: "Luis Mercedes" }),
];
const rutas = [
  { id: 31, estadoOperativo: "PROGRAMADA", fechaRecogida: "2026-11-18", placa: "L-284519", conductor: null },
  { id: 32, estadoOperativo: "EN_CONSOLIDACION", fechaRecogida: "2026-11-19", placa: "L-310245", conductor: { nombre: "Pedro Báez", telefono: null } },
  { id: 26, estadoOperativo: "EN_CURSO", fechaRecogida: "2026-11-17", placa: "L-256038", conductor: { nombre: "Rafael Peña", telefono: null } },
  { id: 20, estadoOperativo: "COMPLETADA", fechaRecogida: "2026-11-10", placa: "L-256038", conductor: null },
];

type Api = Parameters<typeof montarConApi>[0]["api"];
const montar = (api: Api = {}) =>
  montarConApi({
    rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/conductores",
    api: { "GET /conductores": { cuerpo: conductores }, "GET /rutas": { cuerpo: rutas }, ...api },
  });
const fila = (nombre: string) => screen.findByRole("row", { name: new RegExp(nombre) });

describe("Conductores (RF-01.2)", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(ahora) }); });
  afterEach(() => { vi.useRealTimers(); });

  it("muestra EN RUTA, PROGRAMADO o DISPONIBLE según rutaActual", async () => {
    montar();
    const r = within(await fila("Rafael"));
    expect(r.getByText("EN RUTA")).toBeTruthy();
    expect(r.getByText("R-0026 · hoy")).toBeTruthy();
    expect(r.getByText("rafael@ejemplo.com")).toBeTruthy();
    expect(r.getByRole("link", { name: "Ver ruta" }).getAttribute("href")).toBe("/transportista/rutas/26");
    const p = within(await fila("Pedro"));
    expect(p.getByText("PROGRAMADO")).toBeTruthy();
    expect(p.getByText(/^R-0029 · /)).toBeTruthy();
    expect(p.getByRole("button", { name: "Cambiar" })).toBeTruthy();
    const l = within(await fila("Luis"));
    expect(l.getByText("DISPONIBLE")).toBeTruthy();
    expect(l.getByRole("button", { name: "Asignar ruta" })).toBeTruthy();
    expect(l.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(r.queryByRole("button", { name: "Desactivar" })).toBeNull(); // en ruta no se desactiva
    expect(p.queryByRole("button", { name: /activar/i })).toBeNull(); // sin usuario
    expect(screen.getByText(/solo ve las rutas que le asignas/)).toBeTruthy();
  });

  it("el modal solo lista rutas no iniciadas; elegir una llama a PATCH /rutas/:id y recarga la fila", async () => {
    const { fetchMock } = montar({ "PATCH /rutas/31": { cuerpo: {} } });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Asignar ruta" }));
    const modal = await screen.findByRole("dialog");
    expect(await within(modal).findByText(/R-0031/)).toBeTruthy();
    expect(within(modal).getByText(/R-0032/)).toBeTruthy();
    expect(within(modal).getByText(/Conductor actual: Pedro Báez/)).toBeTruthy();
    expect(within(modal).queryByText(/R-0026/)).toBeNull();
    expect(within(modal).queryByText(/R-0020/)).toBeNull();

    const recargada = [...conductores.slice(0, 2), conductor({ id: 3, nombre: "Luis Mercedes", rutaActual: { id: 31, placa: "L-284519", fechaSalida: "2026-11-18T14:00:00Z", estadoOperativo: "PROGRAMADA" } })];
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === "GET" && url.endsWith("/conductores") ? Promise.resolve(new Response(JSON.stringify(recargada))) : original(url, init));
    await userEvent.click(within(modal).getByRole("button", { name: /R-0031/ }));
    expect(await screen.findByText("Conductor asignado")).toBeTruthy();
    expect(cuerpos(fetchMock, "/rutas/31")[0]).toEqual({ conductorId: 3 });
    await waitFor(() => expect(within(screen.getByRole("row", { name: /Luis/ })).getByText("PROGRAMADO")).toBeTruthy());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("doble clic en una ruta envía un solo PATCH", async () => {
    const { fetchMock } = montar({ "PATCH /rutas/31": { cuerpo: {} } });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Asignar ruta" }));
    const boton = await within(await screen.findByRole("dialog")).findByRole("button", { name: /R-0031/ });
    await userEvent.dblClick(boton);
    expect(cuerpos(fetchMock, "/rutas/31")).toHaveLength(1);
  });

  it("409 muestra el mensaje del backend dentro del modal y la fila queda igual", async () => {
    montar({ "PATCH /rutas/31": { status: 409, cuerpo: { error: "El conductor ya tiene otra ruta ese día" } } });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Asignar ruta" }));
    const modal = await screen.findByRole("dialog");
    await userEvent.click(await within(modal).findByRole("button", { name: /R-0031/ }));
    expect(await within(modal).findByText("El conductor ya tiene otra ruta ese día")).toBeTruthy();
    expect(within(await fila("Luis")).getByText("DISPONIBLE")).toBeTruthy();
    expect(screen.queryByText("Conductor asignado")).toBeNull();
  });

  it("muestra el promedio de cada conductor y los comentarios de clientes sin la empresa", async () => {
    montar({
      "GET /conductores": { cuerpo: [conductor({ calificacion: { conductor: 4.5, servicio: 4, total: 2 } }), conductor({ id: 3, nombre: "Luis Mercedes" })] },
      "GET /calificaciones": { cuerpo: [{ id: 1, pedidoId: 148, fecha: ahora, conductor: "Rafael Peña", notaConductor: 4, notaServicio: 5, comentario: "Muy amable" }] },
    });
    expect(within(await fila("Rafael")).getByText("4.5 · 2 calificaciones")).toBeTruthy();
    expect(within(await fila("Luis")).getByText("Sin calificar")).toBeTruthy();
    const tabla = within(await screen.findByRole("table", { name: "Calificaciones de clientes" }));
    expect(tabla.getByText("Muy amable")).toBeTruthy();
    expect(tabla.getByText("PED-0148")).toBeTruthy();
    expect(tabla.queryByText("Empresa")).toBeNull();
    expect(tabla.queryByRole("link")).toBeNull(); // el transportista no tiene páginas de pedidos ni empresas
  });

  it("sin calificaciones lo dice", async () => {
    montar({ "GET /calificaciones": { cuerpo: [] } });
    expect(await screen.findByText("Todavía no hay calificaciones.")).toBeTruthy();
  });

  it("si la lista no carga muestra el error", async () => {
    montar({ "GET /conductores": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });

  it("sin rutas por iniciar el modal lo dice", async () => {
    montar({ "GET /rutas": { cuerpo: [] } });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Asignar ruta" }));
    expect(await screen.findByText("No hay rutas por iniciar.")).toBeTruthy();
  });

  it("agregar conductor envía la invitación y recarga la lista", async () => {
    const { fetchMock } = montar({ "POST /conductores": { status: 201, cuerpo: { id: 9 } } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Agregar conductor" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText("Nombre completo"), "Juan Pérez");
    await userEvent.type(modal.getByLabelText("Correo (será su usuario)"), "juan@carga.do");
    await userEvent.type(modal.getByLabelText("Cédula"), "001-7654321-0");
    await userEvent.type(modal.getByLabelText("Licencia de conducir"), "LIC-9");
    fireEvent.change(modal.getByLabelText("La licencia vence el"), { target: { value: "2029-03-04" } });
    await userEvent.click(modal.getByRole("button", { name: "Enviar invitación" }));
    expect(await screen.findByText("Invitación enviada")).toBeTruthy();
    expect(cuerpos(fetchMock, "/conductores")[0]).toEqual({ nombre: "Juan Pérez", email: "juan@carga.do", telefono: "", cedula: "001-7654321-0", licencia: "LIC-9", vencimientoLicencia: "2029-03-04" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("RF-05.9: marca la licencia vencida o sin fecha y guarda la nueva", async () => {
    const vencida = conductor({ id: 3, nombre: "Luis Mercedes", vencimientoLicencia: "2026-11-01", estadoLicencia: "VENCIDO" });
    const sinFecha = conductor({ id: 5, nombre: "Eva Sin Fecha", vencimientoLicencia: null, estadoLicencia: "SIN_FECHA" });
    const { fetchMock } = montar({ "GET /conductores": { cuerpo: [conductores[0], vencida, sinFecha] }, "PATCH /conductores/3": { status: 204 } });
    expect(within(await fila("Luis")).getByText("VENCIDO")).toBeTruthy();
    expect(within(await fila("Eva")).getByText("FALTA LA FECHA")).toBeTruthy();
    expect(within(await fila("Rafael")).queryByText(/VENC|FALTA/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Licencia de Luis Mercedes" }));
    const modal = within(screen.getByRole("dialog"));
    fireEvent.change(modal.getByLabelText("La licencia vence el"), { target: { value: "2030-11-01" } });
    await userEvent.click(modal.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Licencia actualizada")).toBeTruthy();
    expect(cuerpos(fetchMock, "/conductores/3")[0]).toEqual({ vencimientoLicencia: "2030-11-01" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("un error al agregar se muestra en el modal", async () => {
    montar({ "POST /conductores": { status: 409, cuerpo: { error: "La cédula ya está registrada" } } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Agregar conductor" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText("Nombre completo"), "Juan");
    await userEvent.type(modal.getByLabelText("Correo (será su usuario)"), "juan@carga.do");
    await userEvent.type(modal.getByLabelText("Cédula"), "00176543210");
    await userEvent.type(modal.getByLabelText("Licencia de conducir"), "L");
    fireEvent.change(modal.getByLabelText("La licencia vence el"), { target: { value: "2029-03-04" } });
    await userEvent.click(modal.getByRole("button", { name: "Enviar invitación" }));
    expect(await modal.findByText("La cédula ya está registrada")).toBeTruthy();
  });

  it("desactivar y activar llaman a PATCH /conductores/:id; un inactivo solo muestra Activar", async () => {
    const inactivo = conductor({ id: 4, nombre: "Ana Inactiva", usuario: { email: "ana@carga.do", telefono: null, activo: false } });
    const { fetchMock } = montar({ "GET /conductores": { cuerpo: [...conductores, inactivo] }, "PATCH /conductores/3": { status: 204 }, "PATCH /conductores/4": { status: 204 } });
    const a = within(await fila("Ana"));
    expect(a.getByText("INACTIVO")).toBeTruthy();
    expect(a.queryByRole("button", { name: "Asignar ruta" })).toBeNull();
    await userEvent.click(a.getByRole("button", { name: "Activar" }));
    expect(await screen.findByText("Ana Inactiva puede volver a recibir rutas")).toBeTruthy();
    expect(cuerpos(fetchMock, "/conductores/4")[0]).toEqual({ activo: true });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desactivar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/conductores/3")[0]).toEqual({ activo: false }));
  });

  it("si no se puede desactivar muestra el motivo", async () => {
    montar({ "PATCH /conductores/3": { status: 409, cuerpo: { error: "Tiene rutas sin completar; reasígnalas antes de desactivarlo" } } });
    await userEvent.click(within(await fila("Luis")).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText(/Tiene rutas sin completar/)).toBeTruthy();
  });
});

describe("Conductores: invitación pendiente (Tarea 9)", () => {
  it("muestra INVITACIÓN ENVIADA y permite reenviarla; no se le asigna ruta", async () => {
    const invitado = conductor({ id: 5, nombre: "Pedro Invitado", usuario: { email: "pedro@cibao.do", telefono: null, activo: false, estado: "INVITADO" } });
    const { fetchMock } = montar({ "GET /conductores": { cuerpo: [invitado] }, "POST /conductores/5/invitacion": { status: 204 } });
    const f = within(await fila("Pedro Invitado"));
    expect(f.getByText("INVITACIÓN ENVIADA")).toBeTruthy();
    expect(f.queryByRole("button", { name: /Asignar ruta|Activar/ })).toBeNull();
    await userEvent.click(f.getByRole("button", { name: "Reenviar invitación" }));
    expect(await screen.findByText("Invitación reenviada a pedro@cibao.do")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith("/conductores/5/invitacion") && init?.method === "POST")).toBe(true);
  });
});

describe("Conductores: días no disponibles (RF-05.7)", () => {
  it("el conductor no disponible hoy dice NO DISPONIBLE y su modal manda conductorId", async () => {
    const hoy = diaLocal(new Date().toISOString());
    const { fetchMock } = montar({
      "GET /indisponibilidades": { cuerpo: [{ id: 1, placa: null, conductorId: 3, desde: hoy, hasta: hoy, motivo: "Vacaciones" }] },
      "POST /indisponibilidades": { status: 201, cuerpo: {} },
    });
    expect(within(await fila("Luis Mercedes")).getByText("NO DISPONIBLE")).toBeTruthy();
    expect(within(await fila("Pedro Báez")).queryByText("NO DISPONIBLE")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Días no disponibles de Pedro Báez" }));
    const modal = screen.getByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Desde"), { target: { value: "2030-02-01" } });
    await userEvent.click(within(modal).getByRole("button", { name: "Agregar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/indisponibilidades")).toEqual([{ conductorId: 2, desde: "2030-02-01" }]));
  });
});
