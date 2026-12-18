import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConApi } from "../../test/montar";
import { urlRutaEnMaps } from "../../lib/mapaRuta";
import { hora } from "../../lib/formato";
import { dia, paradaFalsa, rutaFalsa } from "../../test/ruta";
import { almacenCompartido } from "../../test/colaFalsa";
import { cola } from "../../lib/colaOffline";

vi.mock("../../lib/colaOffline", async () => (await import("../../test/colaFalsa")).colaEnMemoria(() => vi.importActual("../../lib/colaOffline")));
beforeEach(() => almacenCompartido.vaciar());

const montar = (api: Parameters<typeof montarConApi>[0]["api"]) => montarConApi({ rol: "CONDUCTOR", ruta: "/conductor", api });

describe("Ruta de hoy", () => {
  it("pide /rutas, marca la parada actual con AHORA y no muestra montos", async () => {
    const paradas = [
      paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }),
      paradaFalsa(1, ["RECOGIDA", 142]), paradaFalsa(2, ["ENTREGA", 142]), paradaFalsa(3, ["ENTREGA", 140]),
    ];
    const { fetchMock } = montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { progreso: { hechas: 1, total: 4 }, paradas })] } });
    expect(await screen.findByRole("heading", { name: "Ruta R-0026 · en curso" })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([u]) => u.endsWith("/rutas"))).toBe(true);
    expect(screen.getByText(/L-256038 · 4 paradas · 74 km/)).toBeTruthy();
    expect(screen.getAllByText("AHORA")).toHaveLength(2); // tarjeta y lista
    expect(screen.getAllByText("HECHA")).toHaveLength(1);
    expect(screen.getAllByText("PENDIENTE")).toHaveLength(2);
    expect(screen.queryByText(/RD\$/)).toBeNull();
    expect(screen.getByRole("link", { name: "Reportar incidencia" }).getAttribute("href")).toBe("/conductor/rutas/26/incidencia");
  });

  it("la tarjeta de la parada actual trae contacto con tel:, Cómo llegar y la carga", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26)] } });
    expect((await screen.findByRole("link", { name: "809-555-0101" })).getAttribute("href")).toBe("tel:809-555-0101");
    const como = screen.getByRole("link", { name: "Cómo llegar" });
    expect(como.getAttribute("href")).toBe("https://www.google.com/maps/dir/?api=1&destination=18.5,-69.9");
    expect(como.getAttribute("target")).toBe("_blank");
    expect(como.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getAllByText("1,200 kg · 4.5 m³ · 12 bultos").length).toBeGreaterThan(0);
  });

  it("en una entrega el contacto es quien recibe, con su nombre y tel:", async () => {
    const entrega = paradaFalsa(0, ["ENTREGA", 140], { contacto: { empresa: "Empresa 140", sucursal: null, nombre: "Luis Gómez", telefono: "809-555-0199" } });
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas: [entrega] })] } });
    expect((await screen.findByRole("link", { name: "809-555-0199" })).getAttribute("href")).toBe("tel:809-555-0199");
    expect(screen.getByText(/Luis Gómez · Empresa 140/)).toBeTruthy();
  });

  it("una copia guardada sin el dato de bultos muestra solo peso y volumen", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas: [paradaFalsa(0, ["RECOGIDA", 140], { bultos: undefined })] })] } });
    expect(await screen.findByText("1,200 kg · 4.5 m³")).toBeTruthy();
  });

  it("en una recogida el botón es 'Confirmar recogida' y llama a POST /pedidos/:id/recogida", async () => {
    const { fetchMock } = montar({ "GET /rutas": { cuerpo: [rutaFalsa(26)] }, "POST /pedidos/140/recogida": { status: 204 } });
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar recogida" }));
    expect(await screen.findByText("Recogida de PED-0140 confirmada")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([u, i]) => u.endsWith("/pedidos/140/recogida") && i?.method === "POST")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Confirmar entrega" })).toBeNull();
    const boton = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar recogida" });
    expect(boton.disabled).toBe(true); // hasta que llegue la ruta recargada
    await userEvent.click(boton);
    expect(fetchMock.mock.calls.filter(([u, i]) => u.endsWith("/pedidos/140/recogida") && i?.method === "POST")).toHaveLength(1);
  });

  it("con la ruta programada, 'Iniciar ruta' la inicia y lleva a la tarjeta de la primera recogida", async () => {
    const programada = rutaFalsa(26, { estadoOperativo: "PROGRAMADA" });
    const { fetchMock } = montar({ "GET /rutas": { cuerpo: [programada] }, "POST /rutas/26/iniciar": { status: 204 } });
    await userEvent.click(await screen.findByRole("button", { name: "Iniciar ruta" }));
    expect(await screen.findByText("Ruta iniciada: ve a la primera recogida")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([u, i]) => u.endsWith("/rutas/26/iniciar") && i?.method === "POST")).toHaveLength(1);
    const tarjeta = screen.getByRole("region", { name: "Parada actual" });
    expect(document.activeElement).toBe(tarjeta);
    expect(tarjeta.textContent).toContain("Parada 1 de 4 · Recogida");
    expect(fetchMock.mock.calls.filter(([u]) => u.endsWith("/rutas")).length).toBeGreaterThan(1); // recarga la ruta
  });

  it("en curso no muestra 'Iniciar ruta'", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(27)] } });
    await screen.findByRole("button", { name: "Confirmar recogida" });
    expect(screen.queryByRole("button", { name: "Iniciar ruta" })).toBeNull();
  });

  it("sin señal 'Iniciar ruta' avisa y la recogida sigue disponible", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { estadoOperativo: "PROGRAMADA" })] }, "POST /rutas/26/iniciar": { sinRed: true } });
    await userEvent.click(await screen.findByRole("button", { name: "Iniciar ruta" }));
    expect(await screen.findByText("No se pudo conectar con el servidor")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar recogida" }).disabled).toBe(false);
  });

  it("si la recogida falla muestra el mensaje del backend", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26)] }, "POST /pedidos/140/recogida": { status: 409, cuerpo: { error: "La ruta aún no está cerrada" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar recogida" }));
    expect((await screen.findByRole("alert")).textContent).toBe("La ruta aún no está cerrada");
  });

  it("en una entrega 'Confirmar entrega' abre la pantalla de entrega", async () => {
    const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }), paradaFalsa(1, ["ENTREGA", 140])];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] } });
    const enlace = await screen.findByRole("link", { name: "Confirmar entrega" });
    expect(enlace.getAttribute("href")).toBe("/conductor/rutas/26/paradas/140/entrega");
    expect(screen.queryByRole("button", { name: "Confirmar recogida" })).toBeNull();
  });

  it("en una entrega ofrece «No se pudo entregar» debajo de «Confirmar entrega»", async () => {
    const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }), paradaFalsa(1, ["ENTREGA", 140])];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] } });
    const enlace = await screen.findByRole("link", { name: "No se pudo entregar" });
    expect(enlace.getAttribute("href")).toBe("/conductor/rutas/26/paradas/140/no-entrega");
  });

  it("la devolución pendiente lleva a «Confirmar devolución» y la entrega fallida dice NO ENTREGADA", async () => {
    const paradas = [
      paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }),
      paradaFalsa(1, ["ENTREGA", 140], { completadaEn: "2026-11-12T14:00:00Z" }), paradaFalsa(2, ["DEVOLUCION", 140], { horaEstimada: null }),
    ];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] } });
    expect(await screen.findByRole("heading", { name: "Parada 3 de 3 · Devolución en Empresa 140" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Confirmar devolución" }).getAttribute("href")).toBe("/conductor/rutas/26/paradas/140/devolucion");
    expect(screen.getByText("NO ENTREGADA")).toBeTruthy();
    expect(screen.getAllByText("HECHA")).toHaveLength(1);
  });

  it("con todas las paradas hechas no hay botón de confirmar", async () => {
    const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" })];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { estadoOperativo: "COMPLETADA", paradas })] } });
    expect(await screen.findByText("Todas las paradas de la ruta están hechas")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: /Confirmar/ })).toBeNull());
  });

  it("muestra la primera ruta no completada del día", async () => {
    const hecha = rutaFalsa(25, { estadoOperativo: "COMPLETADA" });
    montar({ "GET /rutas": { cuerpo: [hecha, rutaFalsa(26)] } });
    expect(await screen.findByRole("heading", { name: "Ruta R-0026 · en curso" })).toBeTruthy();
  });

  it("si todas las de hoy están completadas muestra la última", async () => {
    const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "x" })];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(25, { estadoOperativo: "COMPLETADA", paradas }), rutaFalsa(27, { estadoOperativo: "COMPLETADA", paradas })] } });
    expect(await screen.findByRole("heading", { name: "Ruta R-0027 · completada" })).toBeTruthy();
  });

  it("después de medianoche sigue mostrando la ruta EN_CURSO de ayer", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(25, { fechaRecogida: dia(-1) }), rutaFalsa(26, { estadoOperativo: "PROGRAMADA" })] } });
    expect(await screen.findByRole("heading", { name: "Ruta R-0025 · en curso" })).toBeTruthy();
  });

  it("en consolidación no hay botón de recogida, solo el aviso", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { estadoOperativo: "EN_CONSOLIDACION" })] } });
    expect(await screen.findByText("La ruta aún no está cerrada; podrás confirmar cuando salga la hora de recogida.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar recogida" })).toBeNull();
  });

  it("sin rutas hoy muestra el estado vacío", async () => {
    montar({ "GET /rutas": { cuerpo: [] } });
    expect(await screen.findByText("No tienes rutas para hoy")).toBeTruthy();
  });
});

describe("Ruta de hoy: ruta completa en Maps", () => {
  it("ofrece abrir la ruta completa en Maps con las paradas pendientes", async () => {
    const r = rutaFalsa(26);
    montar({ "GET /rutas": { cuerpo: [r] } });
    const a = await screen.findByRole("link", { name: "Abrir ruta completa en Maps" });
    expect(a.getAttribute("href")).toBe(urlRutaEnMaps(r.paradas));
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sin paradas pendientes no muestra el botón de Maps", async () => {
    const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" })];
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26, { estadoOperativo: "COMPLETADA", paradas })] } });
    expect(await screen.findByText("Todas las paradas de la ruta están hechas")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir ruta completa en Maps" })).toBeNull();
  });

  it("sin señal muestra la última ruta guardada y desde cuándo", async () => {
    const guardadoEn = "2026-12-08T13:15:00.000Z";
    localStorage.setItem("rutas-conductor", JSON.stringify({ guardadoEn, rutas: [rutaFalsa(26)] }));
    montar({ "GET /rutas": { sinRed: true } });
    expect(await screen.findByText(`Sin conexión: datos de las ${hora(guardadoEn)}`)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("R-0026");
  });

  it("una parada confirmada sin señal se ve como POR ENVIAR en la ruta guardada", async () => {
    const ruta = rutaFalsa(26);
    Object.assign(ruta.paradas[0], { completadaEn: "2026-12-08T13:00:00.000Z", porEnviar: true });
    localStorage.setItem("rutas-conductor", JSON.stringify({ guardadoEn: "2026-12-08T13:15:00.000Z", rutas: [ruta] }));
    montar({ "GET /rutas": { sinRed: true } });
    expect(await screen.findByText("POR ENVIAR")).toBeTruthy();
  });

  it("sin señal la recogida se guarda en el teléfono y el botón queda desactivado", async () => {
    montar({ "GET /rutas": { cuerpo: [rutaFalsa(26)] }, "POST /pedidos/140/recogida": { sinRed: true } });
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar recogida" }));
    expect(await screen.findByText("Guardada sin conexión: se enviará al volver la señal")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar recogida" }).disabled).toBe(true);
    expect((await cola.estado(1)).pendientes).toMatchObject([{ tipo: "RECOGIDA", pedidoId: 140, rutaId: 26 }]);
  });
});
