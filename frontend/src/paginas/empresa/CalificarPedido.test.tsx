import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PedidoDTO, Rol } from "../../api/tipos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { pedidoFalso, planFalso } from "../../test/pedido";

const entrega = { en: "2026-11-20T18:00:00Z", recibidoPor: "María", bultosCompletos: true, nota: null, tieneFoto: false };
const entregado = (extra: Partial<PedidoDTO> = {}) => pedidoFalso({ estado: "ENTREGADO", entrega, cargoCancelacion: null, ...extra });
const calificado = { notaConductor: 5, notaServicio: 3, comentario: "Llegó a tiempo" };

type Opciones = { pedido: PedidoDTO; rol?: Rol; post?: { status?: number; cuerpo?: unknown } };
const montar = ({ pedido, rol = "CLIENTE", post }: Opciones) =>
  montarConApi({
    rol, ruta: rol === "ADMIN_PLATAFORMA" ? "/plataforma/pedidos/148" : "/empresa/pedidos/148",
    api: {
      "GET /pedidos/148": { cuerpo: pedido }, "GET /pedidos/148/ruta": { cuerpo: planFalso },
      ...(post ? { "POST /pedidos/148/calificacion": post } : {}),
    },
  });

describe("Calificar el pedido (RF-02.6)", () => {
  it("pide las dos notas, envía notas y comentario y muestra la calificación guardada", async () => {
    const { fetchMock } = montar({ pedido: entregado(), post: { cuerpo: entregado({ calificacion: calificado }) } });
    const enviar = await screen.findByRole("button", { name: "Enviar calificación" });
    await userEvent.click(enviar);
    expect(screen.getByRole("alert").textContent).toBe("Elige una nota para el conductor y otra para el servicio.");
    expect(cuerpos(fetchMock, "/calificacion")).toEqual([]);

    const [conductor, servicio] = screen.getAllByRole("group");
    await userEvent.click(conductor.querySelector<HTMLInputElement>('input[value="5"]')!);
    await userEvent.click(servicio.querySelector<HTMLInputElement>('input[value="3"]')!);
    await userEvent.type(screen.getByLabelText("Comentario (opcional)"), "Llegó a tiempo");
    await userEvent.click(enviar);

    expect(await screen.findByText("TU CALIFICACIÓN")).toBeTruthy();
    expect(cuerpos(fetchMock, "/calificacion")).toEqual([{ notaConductor: 5, notaServicio: 3, comentario: "Llegó a tiempo" }]);
    expect(screen.getByRole("img", { name: "5 de 5" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "3 de 5" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar calificación" })).toBeNull();
  });

  it("si la respuesta no trae la calificación, muestra la enviada y no deja el botón cargando", async () => {
    montar({ pedido: entregado(), post: { cuerpo: entregado() } });
    await userEvent.click((await screen.findAllByRole("radio", { name: "4 de 5" }))[0]);
    await userEvent.click(screen.getAllByRole("radio", { name: "2 de 5" })[1]);
    await userEvent.click(screen.getByRole("button", { name: "Enviar calificación" }));
    expect(await screen.findByText("TU CALIFICACIÓN")).toBeTruthy();
    expect(screen.getByRole("img", { name: "4 de 5" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "2 de 5" })).toBeTruthy();
    expect(screen.queryByText("Comentario")).toBeNull();
  });

  it("un error del backend se muestra y deja reintentar", async () => {
    montar({ pedido: entregado(), post: { status: 409, cuerpo: { error: "Este pedido ya fue calificado" } } });
    await userEvent.click((await screen.findAllByRole("radio", { name: "4 de 5" }))[0]);
    await userEvent.click(screen.getAllByRole("radio", { name: "4 de 5" })[1]);
    await userEvent.click(screen.getByRole("button", { name: "Enviar calificación" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Este pedido ya fue calificado"));
    expect(screen.getByRole("button", { name: "Enviar calificación" })).toBeTruthy();
  });

  it("un pedido no entregado no se puede calificar", async () => {
    montar({ pedido: pedidoFalso() });
    expect(await screen.findByText("ESTADO DEL PEDIDO")).toBeTruthy();
    expect(screen.queryByText("¿CÓMO TE FUE?")).toBeNull();
  });

  it("ya calificado muestra la calificación sin formulario", async () => {
    montar({ pedido: entregado({ calificacion: { ...calificado, comentario: null } }) });
    expect(await screen.findByText("TU CALIFICACIÓN")).toBeTruthy();
    expect(screen.queryByText("Comentario")).toBeNull();
    expect(screen.queryByRole("button", { name: "Enviar calificación" })).toBeNull();
  });

  it("la plataforma ve la calificación del cliente pero no puede calificar", async () => {
    montar({ pedido: entregado({ calificacion: calificado }), rol: "ADMIN_PLATAFORMA" });
    expect(await screen.findByText("CALIFICACIÓN DEL CLIENTE")).toBeTruthy();
    expect(screen.getByText("Llegó a tiempo")).toBeTruthy();
  });

  it("la plataforma no ve formulario en un pedido entregado sin calificar", async () => {
    montar({ pedido: entregado(), rol: "ADMIN_PLATAFORMA" });
    expect(await screen.findByText("ENTREGA")).toBeTruthy();
    expect(screen.queryByText("¿CÓMO TE FUE?")).toBeNull();
  });
});
