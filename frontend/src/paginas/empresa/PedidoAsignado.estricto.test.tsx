import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { montarConApi } from "../../test/montar";
import { pedidoFalso, planFalso } from "../../test/pedido";

// El ToastProvider real muestra un solo mensaje a la vez: se espía useToast para contar las llamadas.
const toast = vi.hoisted(() => vi.fn());
vi.mock("../../componentes/Toast", async (original) => ({ ...await original<typeof import("../../componentes/Toast")>(), useToast: () => toast }));

const api = { "GET /pedidos/148": { cuerpo: pedidoFalso() }, "GET /pedidos/148/ruta": { cuerpo: planFalso } };

describe("Pedido asignado (07b) en StrictMode", () => {
  it("el aviso de pedido creado sale una sola vez", async () => {
    const { router } = montarConApi({ rol: "CLIENTE", ruta: { pathname: "/empresa/pedidos/148/asignado", state: { nuevo: true } }, api, estricto: true });
    expect(await screen.findByText("RD$ 1,612.80")).toBeTruthy();
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Pedido PED-0148 creado");
  });
});
