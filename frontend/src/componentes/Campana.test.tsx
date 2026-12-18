import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConApi } from "../test/montar";
import { pedidoFalso } from "../test/pedido";

const bandeja = {
  notificaciones: [
    { id: 2, tipo: "COBRO_RECHAZADO", mensaje: "No se pudo cobrar el pedido PED-0148", pedidoId: 148, enviadaEn: "2026-11-20T14:00:00Z" },
    { id: 1, tipo: "RECOGIDA", mensaje: "Recogimos tu pedido PED-0148", pedidoId: 148, enviadaEn: "2026-11-20T13:00:00Z" },
  ],
  noLeidas: 2,
};
const api = {
  "GET /notificaciones": { cuerpo: bandeja }, "POST /notificaciones/leidas": { status: 204 },
  "GET /pedidos/148": { cuerpo: pedidoFalso() },
};

type Mock = ReturnType<typeof montarConApi>["fetchMock"];
const marcadas = (m: Mock) => m.mock.calls.filter(([url, init]) => url.endsWith("/notificaciones/leidas") && init?.method === "POST");

describe("Campana", () => {
  it("muestra cuántas hay sin leer; al abrirla lista los avisos con enlace al pedido y las marca como leídas", async () => {
    const { fetchMock, router } = montarConApi({ rol: "CLIENTE", ruta: "/empresa/perfil", api });
    const boton = await screen.findByRole("button", { name: "Notificaciones, 2 sin leer" });
    expect(within(boton).getByText("2")).toBeTruthy();
    await userEvent.click(boton);
    const lista = screen.getByRole("list", { name: "Notificaciones" });
    expect(within(lista).getByText("No se pudo cobrar el pedido PED-0148")).toBeTruthy();
    await waitFor(() => expect(marcadas(fetchMock)).toHaveLength(1));
    expect(await screen.findByRole("button", { name: "Notificaciones" })).toBeTruthy();
    await userEvent.click(within(lista).getByRole("link", { name: /Recogimos tu pedido/ }));
    expect(router.state.location.pathname).toBe("/empresa/pedidos/148");
  });

  it("sin avisos lo dice y no marca nada", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa/perfil", api: { ...api, "GET /notificaciones": { cuerpo: { notificaciones: [], noLeidas: 0 } } } });
    await userEvent.click(await screen.findByRole("button", { name: "Notificaciones" }));
    expect(screen.getByText("No tienes notificaciones.")).toBeTruthy();
    expect(marcadas(fetchMock)).toHaveLength(0);
  });

  it("guarda su lugar mientras carga o si falla, para que la pantalla no salte", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/perfil", api: { ...api, "GET /notificaciones": { status: 500 } } });
    const primero = (await screen.findByRole("main")).firstElementChild;
    expect(primero?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("button", { name: /Notificaciones/ })).toBeNull();
  });

  it("los roles de transporte no la tienen", async () => {
    montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/perfil", api });
    expect(await screen.findByText("Cerrar sesión")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Notificaciones/ })).toBeNull();
  });
});
