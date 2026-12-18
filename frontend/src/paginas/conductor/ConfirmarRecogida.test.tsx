import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { rutaFalsa } from "../../test/ruta";
import { almacenCompartido } from "../../test/colaFalsa";
import { cola } from "../../lib/colaOffline";

vi.mock("../../lib/colaOffline", async () => (await import("../../test/colaFalsa")).colaEnMemoria(() => vi.importActual("../../lib/colaOffline")));
vi.mock("../../lib/reducirFoto", () => ({ reducirFoto: vi.fn(() => Promise.resolve("data:image/jpeg;base64,FOTO")) }));

type Post = { status?: number; cuerpo?: unknown; sinRed?: boolean };
const URL = "/conductor/rutas/26/paradas/140/recogida";
const montar = (post: Record<string, Post> = {}) =>
  montarConApi({ rol: "CONDUCTOR", ruta: URL, api: { "GET /rutas": { cuerpo: [rutaFalsa(26)] }, ...post } });
const bultos = () => screen.findByLabelText<HTMLInputElement>("Bultos recogidos");

beforeEach(() => almacenCompartido.vaciar());

describe("Confirmar recogida", () => {
  it("el conteo viene lleno con los bultos del pedido; envía conteo y foto y vuelve a Ruta de hoy", async () => {
    const { fetchMock, router } = montar({ "POST /pedidos/140/recogida": { status: 204 } });
    expect((await bultos()).value).toBe("12");
    await userEvent.upload(screen.getByLabelText("Foto de la carga (opcional)"), new File(["x"], "f", { type: "image/jpeg" }));
    await screen.findByAltText("Vista previa de la foto");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    expect(cuerpos(fetchMock, "/pedidos/140/recogida")).toEqual([{ bultos: "12", foto: expect.any(Blob) as Blob }]);
    expect(await screen.findByText("Recogida de PED-0140 confirmada")).toBeTruthy();
  });

  it("si el conteo cambia, la nota pasa a ser obligatoria", async () => {
    const { fetchMock } = montar({ "POST /pedidos/140/recogida": { status: 204 } });
    await userEvent.clear(await bultos());
    await userEvent.type(await bultos(), "11");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Explica la diferencia de bultos");
    expect(cuerpos(fetchMock, "/pedidos/140/recogida")).toHaveLength(0);
    await userEvent.type(screen.getByLabelText("Nota"), "Falta una caja");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos/140/recogida")).toEqual([{ bultos: "11", nota: "Falta una caja" }]));
  });

  it("la nota opcional se envía aunque los bultos coincidan", async () => {
    const { fetchMock } = montar({ "POST /pedidos/140/recogida": { status: 204 } });
    await bultos();
    await userEvent.type(screen.getByLabelText("Nota (opcional)"), " Caja mojada ");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos/140/recogida")).toEqual([{ bultos: "12", nota: "Caja mojada" }]));
  });

  it("sin señal se encola con el conteo y la foto", async () => {
    const { router } = montar({ "POST /pedidos/140/recogida": { sinRed: true } });
    await userEvent.upload(await screen.findByLabelText("Foto de la carga (opcional)"), new File(["x"], "f", { type: "image/jpeg" }));
    await screen.findByAltText("Vista previa de la foto");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    expect(await screen.findByText("Guardada sin conexión: se enviará al volver la señal")).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    const [p] = (await cola.estado(1)).pendientes;
    expect(p).toMatchObject({ tipo: "RECOGIDA", pedidoId: 140, rutaId: 26, cuerpo: { bultos: 12, foto: "data:image/jpeg;base64,FOTO" } });
  });

  it("si el servidor la rechaza muestra su mensaje", async () => {
    montar({ "POST /pedidos/140/recogida": { status: 409, cuerpo: { error: "La ruta aún no está cerrada" } } });
    await bultos();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recogida" }));
    expect((await screen.findByRole("alert")).textContent).toBe("La ruta aún no está cerrada");
  });
});
