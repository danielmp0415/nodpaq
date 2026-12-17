import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { montarConApi } from "../../test/montar";
import { pedidoFalso, planFalso } from "../../test/pedido";

const api = { "GET /pedidos/148": { cuerpo: pedidoFalso() }, "GET /pedidos/148/ruta": { cuerpo: planFalso } };

describe("Pedido asignado (07b)", () => {
  it("07b muestra precio con insignia ESTIMADO, envío individual y ahorro", async () => {
    const { router } = montarConApi({ rol: "CLIENTE", ruta: { pathname: "/empresa/pedidos/148/asignado", state: { nuevo: true } }, api });
    expect(await screen.findByText("RD$ 1,612.80")).toBeTruthy();
    expect(screen.getByText("ESTIMADO")).toBeTruthy();
    expect(screen.getByText(/Precio estimado: se recalcula cuando otros pedidos entran o salen/)).toBeTruthy();
    expect(screen.getByText("RD$ 2,176.00")).toBeTruthy();
    expect(screen.getByText("RD$ 563.20")).toBeTruthy();
    expect(screen.getByText("Vie 20 nov 2026")).toBeTruthy();
    expect(screen.getByText("La hora se calcula al cerrar la ruta. Te la enviamos por correo un día antes.")).toBeTruthy();
    expect(screen.getByText("ASIGNADO A RUTA")).toBeTruthy();
    expect(screen.getByText("Comparte camión con 2 pedidos de otros clientes.")).toBeTruthy();
    expect(screen.getByText("R-0034")).toBeTruthy();
    expect(await screen.findByText("Pedido PED-0148 creado")).toBeTruthy();
    await waitFor(() => expect(router.state.location.state).toBeNull()); // una recarga ya no trae el aviso
  });

  it("con hora estimada muestra la hora y las ventanas de recogida y de entrega", async () => {
    const pedido = pedidoFalso({
      horaRecogidaEstimada: "2026-11-20T13:00:00Z", ventanaRecogida: { inicio: "2026-11-20T11:30:00Z", fin: "2026-11-20T14:30:00Z" },
      ventanaEntrega: { inicio: "2026-11-20T16:00:00Z", fin: "2026-11-20T20:00:00Z" },
    });
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos/148/asignado", api: { ...api, "GET /pedidos/148": { cuerpo: pedido } } });
    expect(await screen.findByText("09:00")).toBeTruthy();
    expect(screen.getByText("07:30–10:30")).toBeTruthy();
    expect(screen.getByText("12:00–16:00")).toBeTruthy();
    expect(screen.getByText(/La hora puede moverse dentro de la ventana/)).toBeTruthy();
  });

  it("sin state no hay toast", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos/148/asignado", api });
    expect(await screen.findByText("RD$ 1,612.80")).toBeTruthy();
    expect(screen.queryByText("Pedido PED-0148 creado")).toBeNull();
  });

  it("si el pedido no carga muestra el error del backend", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos/999/asignado" });
    expect(await screen.findByText("No encontrado")).toBeTruthy();
  });
});
