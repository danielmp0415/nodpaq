import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cola } from "../../lib/colaOffline";
import { almacenCompartido } from "../../test/colaFalsa";
import { simularApi, perfilFalso } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { rutaFalsa } from "../../test/ruta";

vi.mock("../../lib/colaOffline", async () => (await import("../../test/colaFalsa")).colaEnMemoria(() => vi.importActual("../../lib/colaOffline")));

const pendiente = (pedidoId: number, usuarioId = 1) => ({
  usuarioId, tipo: "ENTREGA" as const, pedidoId, rutaId: 26, etiqueta: `PED-0${pedidoId} · Distribuidora Ozama`,
  hechaEn: new Date().toISOString(), cuerpo: { codigo: "123456", recibidoPor: "Ana", bultosCompletos: true },
});
const rutas = { "GET /rutas": { cuerpo: [rutaFalsa(26)] } };
const montar = (post: { status?: number; cuerpo?: unknown; sinRed?: boolean }, perfil = {}) =>
  montarConApi({ rol: "CONDUCTOR", ruta: "/conductor", perfil, api: { ...rutas, "POST /pedidos/141/entrega": post, "POST /pedidos/142/entrega": post } });

beforeEach(async () => {
  almacenCompartido.vaciar();
  await cola.encolar(pendiente(141));
  await cola.encolar(pendiente(142));
});

describe("Estado de la cola del conductor", () => {
  it("muestra las pendientes y desaparece al enviarlas cuando vuelve la señal", async () => {
    montar({ sinRed: true });
    expect(await screen.findByText("2 confirmaciones pendientes de enviar")).toBeTruthy();
    simularApi({ "GET /perfil": { cuerpo: perfilFalso("CONDUCTOR") }, ...rutas, "POST /pedidos/141/entrega": { status: 204 }, "POST /pedidos/142/entrega": { status: 204 } });
    act(() => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(screen.queryByText(/pendientes? de enviar/)).toBeNull());
    expect((await cola.estado(1)).pendientes).toEqual([]);
  });

  it("un código incorrecto deja un aviso con la parada hasta pulsar 'Entendido'", async () => {
    montar({ status: 422, cuerpo: { error: "Código de entrega incorrecto" } });
    const avisos = await screen.findAllByRole("alert");
    expect(avisos[0].textContent).toContain("PED-0141 · Distribuidora Ozama: código incorrecto, vuelve a confirmar la entrega");
    await userEvent.click(screen.getAllByRole("button", { name: "Entendido" })[0]);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Entendido" })).toHaveLength(1));
  });

  it("otro conductor en el mismo teléfono no ve ni envía la cola ajena", async () => {
    const { fetchMock } = montar({ status: 204 }, { id: 2 });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText(/pendientes? de enviar/)).toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/entrega"))).toBe(false);
    expect((await cola.estado(1)).pendientes).toHaveLength(2);
  });
});
