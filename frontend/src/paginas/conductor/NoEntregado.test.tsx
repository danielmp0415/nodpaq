import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { paradaFalsa, rutaFalsa } from "../../test/ruta";
import { almacenCompartido } from "../../test/colaFalsa";
import { cola } from "../../lib/colaOffline";

vi.mock("../../lib/colaOffline", async () => (await import("../../test/colaFalsa")).colaEnMemoria(() => vi.importActual("../../lib/colaOffline")));
vi.mock("../../lib/reducirFoto", () => ({ reducirFoto: vi.fn(() => Promise.resolve("data:image/jpeg;base64,FOTO")) }));

const recogida = paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z", direccion: "Origen 140" });
const paradas = [recogida, paradaFalsa(1, ["ENTREGA", 140])];
type Post = { status?: number; cuerpo?: unknown; sinRed?: boolean };
const montar = (url: string, post: Record<string, Post> = {}, lista = paradas) =>
  montarConApi({ rol: "CONDUCTOR", ruta: url, api: { "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas: lista })] }, ...post } });
const NO_ENTREGA = "/conductor/rutas/26/paradas/140/no-entrega";

beforeEach(() => almacenCompartido.vaciar());

describe("No se pudo entregar", () => {
  it("envía motivo, nota y foto en multipart y vuelve a Ruta de hoy", async () => {
    const { fetchMock, router } = montar(NO_ENTREGA, { "POST /pedidos/140/no-entrega": { status: 204 } });
    await userEvent.click(await screen.findByLabelText("Rechazó la carga"));
    await userEvent.type(screen.getByLabelText("Nota (opcional)"), "No quiso firmar");
    await userEvent.upload(screen.getByLabelText("Foto del lugar (opcional)"), new File(["x"], "f", { type: "image/jpeg" }));
    await screen.findByAltText("Vista previa de la foto");
    await userEvent.click(screen.getByRole("button", { name: "Registrar no entrega" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    expect(cuerpos(fetchMock, "/pedidos/140/no-entrega")).toEqual([{ motivo: "RECHAZADO", nota: "No quiso firmar", foto: expect.any(Blob) as Blob }]);
    expect(await screen.findByText("PED-0140: la carga vuelve al origen al final de la ruta")).toBeTruthy();
  });

  it("con «Otro motivo» la nota es obligatoria; sin motivo no envía", async () => {
    const { fetchMock } = montar(NO_ENTREGA, { "POST /pedidos/140/no-entrega": { status: 204 } });
    await userEvent.click(await screen.findByRole("button", { name: "Registrar no entrega" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Elige el motivo");
    await userEvent.click(screen.getByLabelText("Otro motivo"));
    await userEvent.click(screen.getByRole("button", { name: "Registrar no entrega" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Explica por qué no se pudo entregar");
    expect(cuerpos(fetchMock, "/pedidos/140/no-entrega")).toHaveLength(0);
  });

  it("sin señal se encola y la copia deja la entrega hecha con la devolución al final", async () => {
    const { router } = montar(NO_ENTREGA, { "POST /pedidos/140/no-entrega": { sinRed: true } });
    await userEvent.click(await screen.findByLabelText("No estaba el destinatario"));
    await userEvent.click(screen.getByRole("button", { name: "Registrar no entrega" }));
    expect(await screen.findByText("Guardada sin conexión: se enviará al volver la señal")).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    const [p] = (await cola.estado(1)).pendientes;
    expect(p).toMatchObject({ tipo: "NO_ENTREGA", pedidoId: 140, cuerpo: { motivo: "AUSENTE" } });
  });
});

describe("Confirmar devolución", () => {
  const devolucion = paradaFalsa(2, ["DEVOLUCION", 140], { direccion: "Origen 140", horaEstimada: null });
  const conDevolucion = [recogida, paradaFalsa(1, ["ENTREGA", 140], { completadaEn: "2026-11-12T14:00:00Z", estadoPedido: "EN_DEVOLUCION" }), devolucion];
  const URL = "/conductor/rutas/26/paradas/140/devolucion";

  it("muestra la dirección de origen y envía quién recibe", async () => {
    const { fetchMock, router } = montar(URL, { "POST /pedidos/140/devolucion": { status: 204 } }, conDevolucion);
    expect(await screen.findByText("Origen 140")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar devolución" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Indica quién recibió la carga");
    await userEvent.type(screen.getByLabelText("Recibido por"), "Encargado");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar devolución" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    expect(cuerpos(fetchMock, "/pedidos/140/devolucion")).toEqual([{ recibidoPor: "Encargado" }]);
  });

  it("una parada que no es de la ruta → 'Parada no encontrada'", async () => {
    montar(URL);
    expect(await screen.findByText("Parada no encontrada")).toBeTruthy();
  });
});
