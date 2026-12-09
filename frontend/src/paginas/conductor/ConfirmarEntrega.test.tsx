import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { reducirFoto } from "../../lib/reducirFoto";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { paradaFalsa, rutaFalsa } from "../../test/ruta";
import { almacenCompartido } from "../../test/colaFalsa";
import { cola } from "../../lib/colaOffline";

vi.mock("../../lib/colaOffline", async () => (await import("../../test/colaFalsa")).colaEnMemoria(() => vi.importActual("../../lib/colaOffline")));
vi.mock("../../lib/reducirFoto", () => ({ reducirFoto: vi.fn(() => Promise.resolve("data:image/jpeg;base64,FOTO")) }));

const paradas = [paradaFalsa(0, ["RECOGIDA", 140], { completadaEn: "2026-11-12T12:30:00Z" }), paradaFalsa(1, ["ENTREGA", 140])];
const URL_ENTREGA = "/conductor/rutas/26/paradas/140/entrega";
const montar = (post: { status?: number; cuerpo?: unknown; espera?: Promise<void>; sinRed?: boolean } = { status: 204 }) =>
  montarConApi({ rol: "CONDUCTOR", ruta: URL_ENTREGA, api: { "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] }, "POST /pedidos/140/entrega": post } });

const escribirCodigo = async () => {
  await userEvent.click(await screen.findByLabelText("Dígito 1"));
  await userEvent.paste("123456");
};
const confirmar = () => userEvent.click(screen.getByRole("button", { name: "Confirmar entrega" }));
const subirFoto = (tipo = "image/jpeg") =>
  userEvent.upload(screen.getByLabelText("Agregar foto del recibido (opcional)"), new File(["x"], "r", { type: tipo }));

beforeEach(() => { vi.mocked(reducirFoto).mockClear(); almacenCompartido.vaciar(); });

describe("Confirmar entrega", () => {
  it("el grupo del código se llama 'Código de entrega'", async () => {
    montar();
    expect(await screen.findByRole("group", { name: "Código de entrega" })).toBeTruthy();
  });

  it("envía código, recibidoPor, bultosCompletos, nota y foto reducida, y vuelve a Ruta de hoy", async () => {
    const { fetchMock, router } = montar();
    await escribirCodigo();
    await userEvent.type(screen.getByLabelText("Recibido por"), "María Pérez");
    await userEvent.click(screen.getByLabelText("Se entregaron los bultos completos"));
    await userEvent.type(screen.getByLabelText("Nota para el cliente (opcional)"), "Dejado en recepción");
    await subirFoto();
    expect(await screen.findByAltText("Vista previa de la foto")).toBeTruthy();
    await confirmar();
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    const [enviado] = cuerpos(fetchMock, "/pedidos/140/entrega");
    // Formulario (multipart): la foto va como archivo, no como texto dentro del JSON.
    expect(enviado).toEqual({ codigo: "123456", recibidoPor: "María Pérez", bultosCompletos: "false", nota: "Dejado en recepción", foto: expect.any(Blob) as Blob });
    const foto = enviado.foto as Blob;
    expect(foto.type).toBe("image/jpeg");
    expect(new Uint8Array(await foto.arrayBuffer())).toEqual(Uint8Array.from(atob("FOTO"), (c) => c.charCodeAt(0)));
    expect(await screen.findByText("Entrega de PED-0140 confirmada")).toBeTruthy();
  });

  it("sin foto ni nota también se envía; sin 'Recibido por' o sin código no", async () => {
    const { fetchMock } = montar();
    await screen.findByLabelText("Recibido por");
    await confirmar();
    expect((await screen.findByRole("alert")).textContent).toBe("Indica quién recibió");
    await userEvent.type(screen.getByLabelText("Recibido por"), "María");
    await confirmar();
    expect((await screen.findByRole("alert")).textContent).toBe("Escribe el código de 6 dígitos");
    expect(cuerpos(fetchMock, "/pedidos/140/entrega")).toHaveLength(0);
    await escribirCodigo();
    await confirmar();
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos/140/entrega")).toEqual([{ codigo: "123456", recibidoPor: "María", bultosCompletos: "true" }]));
  });

  it("doble clic en Confirmar envía una sola vez", async () => {
    let soltar = () => {};
    const { fetchMock } = montar({ status: 204, espera: new Promise<void>((r) => { soltar = r; }) });
    await escribirCodigo();
    await userEvent.type(screen.getByLabelText("Recibido por"), "María");
    await userEvent.dblClick(screen.getByRole("button", { name: "Confirmar entrega" }));
    soltar();
    await screen.findByText("Entrega de PED-0140 confirmada");
    expect(cuerpos(fetchMock, "/pedidos/140/entrega")).toHaveLength(1);
  });

  it("código incorrecto (422) muestra el mensaje y conserva lo escrito y la foto", async () => {
    montar({ status: 422, cuerpo: { error: "Código de entrega incorrecto" } });
    await escribirCodigo();
    await userEvent.type(screen.getByLabelText("Recibido por"), "María");
    await subirFoto("image/png");
    await screen.findByAltText("Vista previa de la foto");
    await confirmar();
    expect((await screen.findByRole("alert")).textContent).toBe("Código incorrecto, pídelo de nuevo a quien recibe");
    expect((screen.getByLabelText<HTMLInputElement>("Recibido por")).value).toBe("María");
    expect((screen.getByLabelText<HTMLInputElement>("Dígito 6")).value).toBe("6");
    expect(screen.getByAltText("Vista previa de la foto")).toBeTruthy();
  });

  it("429 muestra el mensaje del backend", async () => {
    montar({ status: 429, cuerpo: { error: "Demasiados intentos con el código de entrega" } });
    await escribirCodigo();
    await userEvent.type(screen.getByLabelText("Recibido por"), "María");
    await confirmar();
    expect((await screen.findByRole("alert")).textContent).toBe("Demasiados intentos con el código de entrega");
  });

  it("si se elige otra foto mientras la anterior se reduce, gana la última", async () => {
    let soltarVieja: (url: string) => void = () => undefined;
    vi.mocked(reducirFoto).mockImplementationOnce(() => new Promise<string>((r) => { soltarVieja = r; }));
    montar();
    await screen.findByLabelText("Recibido por");
    await subirFoto();
    await subirFoto("image/png");
    expect((await screen.findByAltText("Vista previa de la foto")).getAttribute("src")).toBe("data:image/jpeg;base64,FOTO");
    soltarVieja("data:image/jpeg;base64,VIEJA");
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByAltText("Vista previa de la foto").getAttribute("src")).toBe("data:image/jpeg;base64,FOTO");
  });

  it("si la foto no se puede procesar avisa y sigue sin foto", async () => {
    vi.mocked(reducirFoto).mockRejectedValueOnce(new Error("x"));
    montar();
    await screen.findByLabelText("Recibido por");
    await subirFoto("image/png");
    expect((await screen.findByRole("alert")).textContent).toBe("No se pudo procesar la foto, intenta con otra");
    expect(screen.queryByAltText("Vista previa de la foto")).toBeNull();
  });

  it("muestra el resumen de la parada y el aviso del correo; Cancelar vuelve", async () => {
    const { router } = montar();
    expect(await screen.findByText("Empresa 140")).toBeTruthy();
    expect(screen.getByText("Calle 140, Santo Domingo")).toBeTruthy();
    expect(screen.getByText("Al confirmar, el cliente recibe un correo con la hora, quién recibió y la foto.")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Cancelar" }));
    expect(router.state.location.pathname).toBe("/conductor");
  });

  it("una parada que no es de la ruta → 'Parada no encontrada'", async () => {
    montarConApi({ rol: "CONDUCTOR", ruta: "/conductor/rutas/26/paradas/999/entrega", api: { "GET /rutas": { cuerpo: [rutaFalsa(26, { paradas })] } } });
    expect(await screen.findByText("Parada no encontrada")).toBeTruthy();
  });

  it("sin señal la entrega se guarda en el teléfono con la hora del toque y vuelve a Ruta de hoy", async () => {
    const { router } = montar({ sinRed: true });
    await userEvent.type(await screen.findByLabelText("Recibido por"), "Ana");
    await escribirCodigo();
    await subirFoto();
    await screen.findByAltText("Vista previa de la foto");
    const antes = Date.now();
    await confirmar();
    expect(await screen.findByText("Guardada sin conexión: se enviará al volver la señal")).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    const [p] = (await cola.estado(1)).pendientes;
    expect(p).toMatchObject({ tipo: "ENTREGA", pedidoId: 140, rutaId: 26, etiqueta: expect.stringContaining("PED-0140") as string });
    expect(p.cuerpo).toMatchObject({ codigo: "123456", recibidoPor: "Ana", foto: "data:image/jpeg;base64,FOTO" });
    expect(new Date(p.hechaEn).getTime()).toBeGreaterThanOrEqual(antes - 1000);
  });

  it("con señal, un código incorrecto no se encola", async () => {
    montar({ status: 422, cuerpo: { error: "Código de entrega incorrecto" } });
    await userEvent.type(await screen.findByLabelText("Recibido por"), "Ana");
    await escribirCodigo();
    await confirmar();
    expect((await screen.findByRole("alert")).textContent).toContain("Código incorrecto");
    expect((await cola.estado(1)).pendientes).toEqual([]);
  });
});
