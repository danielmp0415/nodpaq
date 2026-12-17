import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Operador } from "../../api/operadores";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { sucursalesFalsas } from "../../test/pedido";

const ana: Operador = { id: 7, nombre: "Ana Operadora", email: "ana@ozama.do", telefono: null, activo: true, sucursal: { id: 1, nombre: "Principal" } };

type Api = Parameters<typeof montarConApi>[0]["api"];
const montar = (api: Api = {}) =>
  montarConApi({
    rol: "ADMIN_CLIENTE", ruta: "/empresa/usuarios",
    api: { "GET /operadores": { cuerpo: [ana] }, "GET /sucursales": { cuerpo: sucursalesFalsas }, ...api },
  });
// Cuántas veces se pidió la lista (la carga inicial más una por cada recarga).
const lecturas = (mock: { mock: { calls: [string, RequestInit?][] } }) =>
  mock.mock.calls.filter(([url, init]) => url.endsWith("/operadores") && (init?.method ?? "GET") === "GET").length;
const fila = (nombre: string) => screen.findByRole("row", { name: new RegExp(nombre) });

describe("Usuarios de la empresa", () => {
  it("lista los operadores con su sucursal y estado", async () => {
    montar();
    const a = within(await fila("Ana"));
    expect(a.getByText("ana@ozama.do")).toBeTruthy();
    expect(a.getByText("Principal")).toBeTruthy();
    expect(a.getByText("ACTIVO")).toBeTruthy();
  });

  it("sin operadores lo dice", async () => {
    montar({ "GET /operadores": { cuerpo: [] } });
    expect(await screen.findByText(/Aún no has invitado a nadie/)).toBeTruthy();
  });

  it("invitar envía nombre, correo y sucursal, avisa y recarga la lista", async () => {
    const { fetchMock } = montar({ "POST /operadores": { status: 201, cuerpo: ana } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Invitar usuario" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText("Nombre completo"), "Pedro Sur");
    await userEvent.type(modal.getByLabelText("Correo (será su usuario)"), "pedro@ozama.do");
    await userEvent.selectOptions(modal.getByLabelText("Sucursal"), "Santiago");
    await userEvent.click(modal.getByRole("button", { name: "Enviar invitación" }));
    expect(await screen.findByText("Invitación enviada")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores")[0]).toEqual({ nombre: "Pedro Sur", email: "pedro@ozama.do", telefono: "", sucursalId: 2 });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(lecturas(fetchMock)).toBe(2));
  });

  it("un correo repetido muestra el error en el modal", async () => {
    montar({ "POST /operadores": { status: 409, cuerpo: { error: "El email ya está registrado" } } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Invitar usuario" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText("Nombre completo"), "Ana");
    await userEvent.type(modal.getByLabelText("Correo (será su usuario)"), "ana@ozama.do");
    await userEvent.click(modal.getByRole("button", { name: "Enviar invitación" }));
    expect(await modal.findByText("El email ya está registrado")).toBeTruthy();
  });

  it("cambiar sucursal solo pide la sucursal", async () => {
    const { fetchMock } = montar({ "PATCH /operadores/7": { cuerpo: ana } });
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Cambiar sucursal" }));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.queryByLabelText("Nombre completo")).toBeNull();
    expect(modal.getByText(/deberá volver a iniciar sesión/)).toBeTruthy();
    await userEvent.selectOptions(modal.getByLabelText("Sucursal"), "Santiago");
    await userEvent.click(modal.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Sucursal cambiada")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores/7")[0]).toEqual({ sucursalId: 2 });
  });

  it("desactivar y activar avisan y recargan la lista", async () => {
    const inactivo: Operador = { ...ana, id: 9, nombre: "Pedro Sur", activo: false };
    const { fetchMock } = montar({ "GET /operadores": { cuerpo: [ana, inactivo] }, "PATCH /operadores/7": { cuerpo: ana }, "PATCH /operadores/9": { cuerpo: ana } });
    expect(within(await fila("Pedro")).getByText("INACTIVO")).toBeTruthy();
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(cuerpos(fetchMock, "/operadores/7")).toEqual([]); // cancelar no desactiva
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Ana Operadora ya no puede entrar")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores/7")[0]).toEqual({ activo: false });
    await userEvent.click(within(await fila("Pedro")).getByRole("button", { name: "Activar" }));
    expect(await screen.findByText("Pedro Sur puede volver a entrar")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores/9")[0]).toEqual({ activo: true });
    await waitFor(() => expect(lecturas(fetchMock)).toBe(3));
  });

  it("si falla al desactivar muestra el mensaje", async () => {
    montar({ "PATCH /operadores/7": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Desactivar" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });

  it("si la lista no carga muestra el error", async () => {
    montar({ "GET /operadores": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });
});

describe("Usuarios: invitación pendiente (Tarea 9)", () => {
  const ines: Operador = { id: 9, nombre: "Inés Invitada", email: "ines@ozama.do", telefono: null, activo: false, estado: "INVITADO", sucursal: { id: 1, nombre: "Principal" } };

  it("muestra INVITACIÓN ENVIADA y reenvía la invitación en vez de activar", async () => {
    const { fetchMock } = montar({ "GET /operadores": { cuerpo: [ana, ines] }, "POST /operadores/9/invitacion": { status: 204 } });
    const f = within(await fila("Inés"));
    expect(f.getByText("INVITACIÓN ENVIADA")).toBeTruthy();
    expect(f.queryByRole("button", { name: "Activar" })).toBeNull();
    await userEvent.click(f.getByRole("button", { name: "Reenviar invitación" }));
    expect(await screen.findByText("Invitación reenviada a ines@ozama.do")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith("/operadores/9/invitacion") && init?.method === "POST")).toBe(true);
  });
});
