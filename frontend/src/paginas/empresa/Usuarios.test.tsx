import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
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

  it("invitar envía nombre, correo y sucursal, y agrega la fila", async () => {
    const nuevo: Operador = { ...ana, id: 8, nombre: "Pedro Sur", email: "pedro@ozama.do", sucursal: { id: 2, nombre: "Santiago" } };
    const { fetchMock } = montar({ "POST /operadores": { status: 201, cuerpo: nuevo } });
    await userEvent.click(await screen.findByRole("button", { name: "+ Invitar usuario" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText("Nombre completo"), "Pedro Sur");
    await userEvent.type(modal.getByLabelText("Correo (será su usuario)"), "pedro@ozama.do");
    await userEvent.selectOptions(modal.getByLabelText("Sucursal"), "Santiago");
    await userEvent.click(modal.getByRole("button", { name: "Enviar invitación" }));
    expect(within(await fila("Pedro")).getByText("Santiago")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores")[0]).toEqual({ nombre: "Pedro Sur", email: "pedro@ozama.do", sucursalId: 2 });
    expect(screen.queryByRole("dialog")).toBeNull();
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

  it("cambiar sucursal solo pide la sucursal y actualiza la fila", async () => {
    const { fetchMock } = montar({ "PATCH /operadores/7": { cuerpo: { ...ana, sucursal: { id: 2, nombre: "Santiago" } } } });
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Cambiar sucursal" }));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.queryByLabelText("Nombre completo")).toBeNull();
    await userEvent.selectOptions(modal.getByLabelText("Sucursal"), "Santiago");
    await userEvent.click(modal.getByRole("button", { name: "Guardar" }));
    expect(await within(await fila("Ana")).findByText("Santiago")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores/7")[0]).toEqual({ sucursalId: 2 });
  });

  it("desactivar cambia el estado; un error se avisa", async () => {
    const { fetchMock } = montar({ "PATCH /operadores/7": { cuerpo: { ...ana, activo: false } } });
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Ana Operadora ya no puede entrar")).toBeTruthy();
    expect(within(await fila("Ana")).getByText("INACTIVO")).toBeTruthy();
    expect(cuerpos(fetchMock, "/operadores/7")[0]).toEqual({ activo: false });
  });

  it("si falla al desactivar muestra el mensaje", async () => {
    montar({ "PATCH /operadores/7": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    await userEvent.click(within(await fila("Ana")).getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });

  it("si la lista no carga muestra el error", async () => {
    montar({ "GET /operadores": { status: 500, cuerpo: { error: "Falla del servidor" } } });
    expect(await screen.findByText("Falla del servidor")).toBeTruthy();
  });
});
