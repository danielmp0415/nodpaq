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

  it("se cierra con Escape (el foco vuelve a la campana) y con un clic fuera", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/perfil", api });
    const boton = await screen.findByRole("button", { name: /Notificaciones/ });
    await userEvent.click(boton);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("list", { name: "Notificaciones" })).toBeNull();
    expect(document.activeElement).toBe(boton);
    await userEvent.click(boton);
    await userEvent.click(screen.getByRole("main"));
    expect(screen.queryByRole("list", { name: "Notificaciones" })).toBeNull();
  });

  it("sin avisos lo dice y no marca nada", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa/perfil", api: { ...api, "GET /notificaciones": { cuerpo: { notificaciones: [], noLeidas: 0 } } } });
    await userEvent.click(await screen.findByRole("button", { name: "Notificaciones" }));
    expect(screen.getByText("No tienes notificaciones.")).toBeTruthy();
    expect(marcadas(fetchMock)).toHaveLength(0);
  });

  it("guarda su lugar junto a la marca mientras carga o si falla, para que la barra no salte", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/perfil", api: { ...api, "GET /notificaciones": { status: 500 } } });
    const marca = (await screen.findByRole("complementary", { name: "Menú lateral" })).firstElementChild;
    expect(marca?.querySelector(":scope > div[aria-hidden='true']")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Notificaciones/ })).toBeNull();
  });

  it("la plataforma no la tiene", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/reclamos", api: { ...api, "GET /reclamos": { cuerpo: [] } } });
    expect(await screen.findByText("Cerrar sesión")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Notificaciones/ })).toBeNull();
  });
});

describe("Campana del transportista y del conductor", () => {
  const avisos = {
    notificaciones: [
      { id: 3, tipo: "LIQUIDACION", mensaje: "Te pagamos RD$ 100.00 (ref. X)", pedidoId: null, rutaId: null, enviadaEn: "2026-11-20T15:00:00Z" },
      { id: 2, tipo: "RUTA_ASIGNADA", mensaje: "Ruta R-0026 asignada", pedidoId: null, rutaId: 26, enviadaEn: "2026-11-20T14:00:00Z" },
    ],
    noLeidas: 1,
  };
  const conAvisos = { ...api, "GET /notificaciones": { cuerpo: avisos } };

  it("el transportista la ve; un aviso de ruta lleva a la ruta y uno sin ruta queda como texto", async () => {
    const { router } = montarConApi({ rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/perfil", api: conAvisos });
    await userEvent.click(await screen.findByRole("button", { name: "Notificaciones, 1 sin leer" }));
    const lista = screen.getByRole("list", { name: "Notificaciones" });
    expect(within(lista).queryByRole("link", { name: /Te pagamos/ })).toBeNull();
    await userEvent.click(within(lista).getByRole("link", { name: /Ruta R-0026 asignada/ }));
    expect(router.state.location.pathname).toBe("/transportista/rutas/26");
  });

  it("el conductor la ve y el enlace va a su detalle de ruta", async () => {
    const { router } = montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/perfil", api: conAvisos });
    await userEvent.click(await screen.findByRole("button", { name: "Notificaciones, 1 sin leer" }));
    await userEvent.click(within(screen.getByRole("list", { name: "Notificaciones" })).getByRole("link", { name: /Ruta R-0026/ }));
    expect(router.state.location.pathname).toBe("/conductor/rutas/26");
  });
});
