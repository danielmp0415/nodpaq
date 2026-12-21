import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ParadaRutaDTO, RutaDTO } from "../../api/rutas";
import type { PanelTransportistaDTO } from "../../api/panel";
import { ultimosMeses } from "../../lib/formato";
import { montarConApi } from "../../test/montar";
import { cuerpos } from "../../test/fetch";

const dia = (d: number) => {
  const f = new Date();
  f.setDate(f.getDate() + d);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
};
const parada = (orden: number, [tipo, pedidoId]: [ParadaRutaDTO["tipo"], number], extra: Partial<ParadaRutaDTO> = {}): ParadaRutaDTO => ({
  orden, tipo, pedidoId, lat: 0, lng: 0, direccion: `Calle ${pedidoId}`, horaEstimada: null, completadaEn: null, recibidoPor: null, pesoKg: 1200, volumenM3: 4.5,
  estadoPedido: "ASIGNADO", contacto: { empresa: `Empresa ${pedidoId}`, sucursal: "Central", telefono: null }, ...extra,
});
const ruta = (id: number, extra: Partial<RutaDTO> = {}): RutaDTO => ({
  id, estado: "PLANIFICADA", estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 4 }, fechaRecogida: dia(3), placa: "L-284519",
  conductor: { nombre: "Pedro Gómez", telefono: null }, distanciaTotalKm: 96, costoPorKm: 64, costoTotal: 6144, horaSalida: "2026-11-18T11:30:00.000Z",
  capacidadPesoKg: 5000, capacidadVolumenM3: 24,
  paradas: [parada(1, ["RECOGIDA", 140]), parada(2, ["RECOGIDA", 142]), parada(3, ["ENTREGA", 142]), parada(4, ["ENTREGA", 140])], ...extra,
});
const camiones = [{ placa: "L-284519", capacidadPesoKg: 5000, capacidadVolumenM3: 24, costoPorKm: 64 }, { placa: "L-2", capacidadPesoKg: 1, capacidadVolumenM3: 1, costoPorKm: 1 }];
const montar = (url: string, rutas: RutaDTO[]) =>
  montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: url, api: { "GET /rutas": { cuerpo: rutas }, "GET /camiones": { cuerpo: camiones } } });

describe("Rutas asignadas", () => {
  it("muestra MAÑANA, PROGRAMADA y EN CONSOLIDACIÓN según estado y fecha", async () => {
    montar("/transportista/rutas", [ruta(1, { fechaRecogida: dia(1) }), ruta(2), ruta(3, { estadoOperativo: "EN_CONSOLIDACION" })]);
    expect(await screen.findByText("MAÑANA")).toBeTruthy();
    expect(screen.getByText("PROGRAMADA")).toBeTruthy();
    expect(screen.getByText("EN CONSOLIDACIÓN")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Ver ruta" })[0]?.getAttribute("href")).toBe("/transportista/rutas/1");
  });

  it("el transportista no pide incidencias", async () => {
    const { fetchMock } = montar("/transportista/rutas", [ruta(1, { estadoOperativo: "EN_CURSO" })]);
    expect(await screen.findByText("EN CURSO")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([u]) => u.includes("/incidencias"))).toBe(false);
  });

  it("muestra EN CURSO con el progreso 'x de y paradas'", async () => {
    montar("/transportista/rutas", [ruta(1, { estadoOperativo: "EN_CURSO", progreso: { hechas: 2, total: 4 } })]);
    expect(await screen.findByText("EN CURSO")).toBeTruthy();
    expect(screen.getByText("2 de 4 paradas")).toBeTruthy();
  });

  it("no lista las rutas COMPLETADA", async () => {
    montar("/transportista/rutas", [ruta(1), ruta(2, { estadoOperativo: "COMPLETADA" })]);
    await screen.findByText("PROGRAMADA");
    expect(screen.getAllByRole("link", { name: "Ver ruta" })).toHaveLength(1);
  });

  it("muestra las rutas de 10 en 10 con Anterior/Siguiente", async () => {
    montar("/transportista/rutas", Array.from({ length: 13 }, (_, i) => ruta(i + 1)));
    expect(await screen.findByText("Mostrando 1–10 de 13")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Ver ruta" })).toHaveLength(10);
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Mostrando 11–13 de 13")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Ver ruta" })).toHaveLength(3);
  });

  it("sin rutas avisa que no hay", async () => {
    montar("/transportista/rutas", []);
    expect(await screen.findByText("No hay rutas asignadas.")).toBeTruthy();
  });
});

describe("Detalle de ruta", () => {
  it("muestra costo, paradas con kg/m³ y el orden de carga", async () => {
    const paradas = [
      parada(0, ["RECOGIDA", 140], { completadaEn: "2026-11-18T12:00:00Z", horaEstimada: "2026-11-18T12:00:00Z" }),
      parada(1, ["RECOGIDA", 142]), parada(2, ["ENTREGA", 142]), parada(3, ["ENTREGA", 140]),
    ];
    montar("/transportista/rutas/5", [ruta(5, { estadoOperativo: "EN_CURSO", progreso: { hechas: 1, total: 4 }, paradas })]);
    expect(await screen.findByText("96 km × RD$ 64.00")).toBeTruthy();
    expect(screen.getByText("RD$ 6,144.00")).toBeTruthy();
    expect(screen.getByText("Peso 2,400 kg / 5,000 kg · 48 % · Volumen 9 m³ / 24 m³ · 38 %")).toBeTruthy();
    expect(screen.getByText(/Mapa no disponible/)).toBeTruthy();
    expect(screen.getByText("Pedro Gómez")).toBeTruthy();
    expect(screen.getByText("1 de 4 paradas")).toBeTruthy();
    expect(screen.getAllByText("1,200 kg").length).toBeGreaterThan(0);
    expect(screen.getAllByText("4.5 m³").length).toBeGreaterThan(0);
    const filas = within(screen.getByRole("table", { name: "Paradas" })).getAllByRole("row").slice(1);
    expect(filas.map((f) => within(f).getAllByRole("cell")[0]?.textContent)).toEqual(["1", "2", "3", "4"]);
    expect(screen.getByText("HECHA")).toBeTruthy();
    expect(screen.getByText("AHORA")).toBeTruthy(); // la primera sin completar, como en la ruta del conductor
    expect(screen.getAllByText("PENDIENTE")).toHaveLength(2);
    const carga = screen.getByRole("region", { name: "Carga en orden inverso a la entrega" });
    expect(within(carga).getAllByRole("listitem")[0]?.textContent).toContain("PED-0140");
  });

  it("en curso, el transportista ve la última ubicación del camión; programada no la consulta", async () => {
    const hace3min = new Date(Date.now() - 3 * 60_000).toISOString();
    const { fetchMock } = montarConApi({
      rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/rutas/5",
      api: { "GET /rutas": { cuerpo: [ruta(5, { estadoOperativo: "EN_CURSO" })] }, "GET /rutas/5/posicion": { cuerpo: { lat: 18.5, lng: -69.9, actualizada: hace3min } } },
    });
    expect(await screen.findByText("Camión: última ubicación hace 3 min · puede haber cambiado")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/rutas/5/posicion"))).toBe(true);
    const programada = montar("/transportista/rutas/6", [ruta(6)]);
    await screen.findByText("Pedro Gómez");
    expect(programada.fetchMock.mock.calls.some(([url]) => url.endsWith("/posicion"))).toBe(false);
  });

  it("el conductor no consulta la ubicación de su propio camión", async () => {
    const { fetchMock } = montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas/5", api: { "GET /rutas": { cuerpo: [ruta(5, { estadoOperativo: "EN_CURSO" })] } } });
    await screen.findByText("Pedro Gómez");
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/posicion"))).toBe(false);
  });

  it("ruta abierta avisa que las horas se calculan al cerrar", async () => {
    montar("/transportista/rutas/5", [ruta(5, { estadoOperativo: "EN_CONSOLIDACION" })]);
    expect(await screen.findByText("Las horas se calculan al cerrar la ruta")).toBeTruthy();
    expect(screen.queryByText("HECHA")).toBeNull();
  });

  it("ruta que no está en la lista → 'Ruta no encontrada'", async () => {
    montar("/transportista/rutas/99", [ruta(5)]);
    expect(await screen.findByText("Ruta no encontrada")).toBeTruthy();
  });

  it("DetalleRuta sin costoTotal (conductor) no muestra el bloque de costo", async () => {
    const sinCosto = { ...ruta(5), costoPorKm: undefined, costoTotal: undefined };
    montar("/transportista/rutas/5", [sinCosto]);
    expect(await screen.findByText("Pedro Gómez")).toBeTruthy();
    expect(screen.queryByText(/RD\$/)).toBeNull();
  });

  it("muestra la ganancia estimada de una ruta cerrada", async () => {
    montar("/transportista/rutas/5", [ruta(5, { netoEstimado: 8100 })]);
    const dato = (await screen.findByText("GANANCIA ESTIMADA")).parentElement as HTMLElement;
    expect(within(dato).getByText("RD$ 8,100.00")).toBeTruthy();
    expect(screen.queryByText("Puede cambiar hasta que la ruta cierre")).toBeNull();
  });

  it("en una ruta abierta la ganancia estimada avisa que puede cambiar", async () => {
    montar("/transportista/rutas/5", [ruta(5, { netoEstimado: 8100, estadoOperativo: "EN_CONSOLIDACION" })]);
    expect(await screen.findByText("Puede cambiar hasta que la ruta cierre")).toBeTruthy();
  });

  it("sin neto estimado (completada) no muestra la ganancia", async () => {
    montar("/transportista/rutas/5", [ruta(5, { netoEstimado: null })]);
    await screen.findByText("Pedro Gómez");
    expect(screen.queryByText("GANANCIA ESTIMADA")).toBeNull();
  });

  it("sin conductor", async () => {
    montar("/transportista/rutas/5", [ruta(5, { conductor: null })]);
    expect(await screen.findByText("Sin conductor")).toBeTruthy();
  });
});

describe("«No puedo hacer esta ruta» (RF-05.8)", () => {
  it("en una ruta programada el transportista avisa con el motivo y queda el aviso, sin el botón", async () => {
    const { fetchMock } = montarConApi({
      rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/rutas/5",
      api: { "GET /rutas": { cuerpo: [ruta(5)] }, "GET /camiones": { cuerpo: camiones }, "POST /rutas/5/rechazo": { status: 204 } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "No puedo hacer esta ruta" }));
    const modal = screen.getByRole("dialog");
    await userEvent.click(within(modal).getByRole("button", { name: "Avisar a la plataforma" }));
    expect((await within(modal).findByRole("alert")).textContent).toBe("Explica por qué no puedes hacerla");
    await userEvent.type(within(modal).getByLabelText("Motivo"), "El camión entra al taller");
    await userEvent.click(within(modal).getByRole("button", { name: "Avisar a la plataforma" }));
    expect(await screen.findByText("Avisaste que no puedes hacerla. Sigue a tu cargo hasta que la plataforma la reasigne")).toBeTruthy();
    expect(cuerpos(fetchMock, "/rutas/5/rechazo")).toEqual([{ motivo: "El camión entra al taller" }]);
    expect(screen.queryByRole("button", { name: "No puedo hacer esta ruta" })).toBeNull();
  });

  it("con rechazoPendiente muestra el aviso y no el botón; en curso tampoco hay botón", async () => {
    montar("/transportista/rutas/5", [ruta(5, { rechazoPendiente: true }), ruta(6, { estadoOperativo: "EN_CURSO" })]);
    expect(await screen.findByText("Avisaste que no puedes hacerla. Sigue a tu cargo hasta que la plataforma la reasigne")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "No puedo hacer esta ruta" })).toBeNull();
  });

  it("la plataforma no ve el botón", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/rutas/5", api: { "GET /rutas": { cuerpo: [ruta(5)] }, "GET /incidencias": { cuerpo: [] } } });
    await screen.findByText("Pedro Gómez");
    expect(screen.queryByRole("button", { name: "No puedo hacer esta ruta" })).toBeNull();
  });
});

describe("Panel del transportista", () => {
  const meses = ultimosMeses(12);
  const panel = (extra: Partial<PanelTransportistaDTO> = {}): PanelTransportistaDTO => ({
    rutas: 2, programadas: 1, enCurso: 0, rutasAtrasadas: 0, proximaSalida: ruta(1, { fechaRecogida: dia(2) }), rutasActivas: [ruta(1, { fechaRecogida: dia(2) }), ruta(2, { estadoOperativo: "EN_CONSOLIDACION" })],
    camiones: 2, disponibles: 1, netoMes: 42000, porCobrar: 9000, netoEstimado: 5400, transferenciasFallidas: 0, montoFallido: 0, reclamosPorResponder: 0, conductoresInvitados: 0,
    camionesFuera: 0, conductoresFuera: 0, sinCuentaBancaria: false, seguros: { vencidos: 0, porVencer: 0, sinFecha: 0 }, licencias: { vencidos: 0, porVencer: 0, sinFecha: 0 }, calificacion: 4.25, calificaciones: 8, ocupacionMes: 0.72,
    puntualidad: { entregas: 4, puntualidad: 0.75 }, puntualidadPorConductor: [{ id: 5, nombre: "Luis Mejía", entregas: 1, puntualidad: 1 }, { id: 6, nombre: "Pedro Gómez", entregas: 3, puntualidad: 0.6667 }],
    serie: meses.map((mes, i) => ({ mes, rutas: i, neto: 1000 * i, ocupacion: i / 20 })), ...extra,
  });
  const montarPanel = (extra: Partial<PanelTransportistaDTO> = {}, url = "/transportista") =>
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: url, api: { "GET /panel/transportista": { cuerpo: panel(extra) } } });

  it("muestra los conteos, la próxima salida y sus rutas, sin descargar todas las rutas ni camiones", async () => {
    const { fetchMock } = montarPanel();
    expect(await screen.findByText("PRÓXIMA SALIDA")).toBeTruthy();
    expect(screen.getByText("1 disponible · 1 con ruta o fuera de servicio")).toBeTruthy();
    expect(screen.getByText("1 programada · 0 en tránsito")).toBeTruthy();
    expect(within(screen.getByRole("table", { name: "Rutas asignadas" })).getAllByRole("row")).toHaveLength(3); // cabecera + 2
    expect(screen.getByRole("link", { name: "Ver rutas" }).getAttribute("href")).toBe("/transportista/rutas");
    expect(fetchMock.mock.calls.some(([u]) => /\/(rutas|camiones)$/.test(String(u)))).toBe(false);
    expect(screen.getByText("Todo al día.")).toBeTruthy();
  });

  it("muestra dinero, ocupación y nota del mes elegido, comparados con el anterior", async () => {
    const { fetchMock } = montarPanel({}, `/transportista?mes=${meses[10] ?? ""}`);
    const ganancia = within((await screen.findByText(/^GANANCIA NETA DE /)).parentElement!);
    expect(ganancia.getByText("RD$ 42,000.00")).toBeTruthy();
    expect(ganancia.getByText(/^↑ 11 % vs\. /)).toBeTruthy(); // 9000 → 10000
    expect(screen.getByText("RD$ 9,000.00")).toBeTruthy();
    expect(screen.getByText("RD$ 5,400.00 más, estimado en rutas activas")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a ganancias" }).getAttribute("href")).toBe("/transportista/ganancias");
    expect(screen.getByText("72 %")).toBeTruthy();
    expect(screen.getByText("de 5 · 8 calificaciones")).toBeTruthy();
    expect(fetchMock.mock.calls.map(([u]) => String(u)).some((u) => u.endsWith(`/panel/transportista?mes=${meses[10]}`))).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Ocupación" }));
    expect(screen.getByRole("img", { name: /^Ocupación por mes: .* 55 %$/ })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Volver a este mes" }));
  });

  it("muestra la puntualidad del mes por conductor", async () => {
    montarPanel();
    expect(await screen.findByText(/^A tiempo el 75 % de 4 entregas de /)).toBeTruthy();
    expect(screen.getByRole("table", { name: "Puntualidad" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    const celdas = within(screen.getByRole("table", { name: "Puntualidad" })).getAllByRole("cell").map((c) => c.textContent);
    expect(celdas).toEqual(["Luis Mejía", "1", "100 %", "Pedro Gómez", "3", "67 %"]);
  });

  it("cada aviso aparece solo si hay algo que atender y lleva a su lista", async () => {
    montarPanel({ rutasAtrasadas: 1, reclamosPorResponder: 2, sinCuentaBancaria: true, transferenciasFallidas: 1, montoFallido: 900, conductoresInvitados: 1, camionesFuera: 1, conductoresFuera: 2, seguros: { vencidos: 1, porVencer: 1, sinFecha: 0 }, licencias: { vencidos: 0, porVencer: 0, sinFecha: 1 } });
    expect(await screen.findByText("1 ruta atrasada")).toBeTruthy();
    const destinos = { "Ver atrasadas": "rutas", Responder: "reclamos", Registrarla: "perfil", "Ver ganancias": "ganancias", "Ver invitaciones": "conductores", "Ver camiones": "flota", "Ver conductores": "conductores", "Revisar seguros": "flota", "Revisar licencias": "conductores" };
    for (const [name, destino] of Object.entries(destinos)) expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(`/transportista/${destino}`);
    expect(screen.getByText("2 reclamos por responder")).toBeTruthy();
    expect(screen.getByText("2 camiones con el seguro por revisar")).toBeTruthy();
    expect(screen.getByText("1 vencido: no reciben rutas · 1 por vencer en 30 días")).toBeTruthy();
    expect(screen.getByText("1 sin fecha registrada")).toBeTruthy();
    expect(screen.getByText(/^RD\$ 900\.00 siguen pendientes/)).toBeTruthy();
    expect(screen.queryByText("Todo al día.")).toBeNull();
  });

  it("sin rutas ni calificaciones lo dice", async () => {
    montarPanel({ puntualidad: { entregas: 0, puntualidad: null }, puntualidadPorConductor: [], proximaSalida: null, rutasActivas: [], calificacion: null, calificaciones: 0 });
    expect(await screen.findByText("Sin salidas programadas")).toBeTruthy();
    expect(screen.getByText("Sin calificaciones")).toBeTruthy();
    expect(screen.getByText(/^Sin entregas en /)).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Puntualidad" })).toBeNull();
  });
});
