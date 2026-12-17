import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { pedidoFalso } from "../../test/pedido";
import { fechaMinima } from "./NuevoPedido";

const RUTA = "/empresa/pedidos/148/editar";
const cotizacion = {
  precio: 1450, precioIndividual: 2300, rutaNueva: false, horaRecogida: "2026-11-20T13:00:00Z",
  ventana: { inicio: "2026-11-20T13:00:00Z", fin: "2026-11-20T21:00:00Z" }, ventanaEntrega: null,
};
const ventanas = { ventanaRecogida: { inicio: "2026-11-20T13:00:00Z", fin: "2026-11-20T21:00:00Z" }, ventanaEntrega: null };

function montar(pedido = pedidoFalso({ estado: "ASIGNADO", fechaRecogida: fechaMinima(), ...ventanas }), extra = {}) {
  return montarConApi({
    rol: "CLIENTE", ruta: RUTA,
    api: {
      "GET /pedidos/148": { cuerpo: pedido }, "POST /pedidos/148/cotizacion-edicion": { cuerpo: cotizacion },
      "PATCH /pedidos/148": { cuerpo: { pedido } }, ...extra,
    },
  });
}

describe("Editar pedido", () => {
  it("con la ruta abierta precarga todo, muestra el precio nuevo y guarda los cambios", async () => {
    const { fetchMock, router } = montar();
    const peso = await screen.findByLabelText<HTMLInputElement>("Peso (kg)");
    expect(peso.value).toBe("800");
    expect(screen.getByLabelText<HTMLInputElement>("Recoger desde").value).toBe("09:00");
    expect(screen.getByLabelText<HTMLInputElement>("Nombre de quien recibe").value).toBe("Luis Gómez");
    await userEvent.clear(peso);
    await userEvent.type(peso, "2000");
    await userEvent.click(screen.getByRole("button", { name: "Ver precio nuevo" }));
    expect(await screen.findByText("RD$ 1,450.00")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos/148/cotizacion-edicion")[0]).toMatchObject({ pesoKg: 2000, horario: { recogidaDesde: "09:00", recogidaHasta: "17:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148"));
    expect(cuerpos(fetchMock, "/pedidos/148")[0]).toMatchObject({ pesoKg: 2000, destinatario: { nombre: "Luis Gómez" } });
  });

  it("con la ruta cerrada solo deja cambiar quién recibe y la descripción", async () => {
    const { fetchMock } = montar(pedidoFalso({ estado: "PROGRAMADO", ...ventanas }));
    expect(await screen.findByText("La ruta ya cerró: solo puedes cambiar quién recibe y la descripción.")).toBeTruthy();
    expect(screen.queryByLabelText("Peso (kg)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver precio nuevo" })).toBeNull();
    const nombre = screen.getByLabelText("Nombre de quien recibe");
    await userEvent.clear(nombre);
    await userEvent.type(nombre, "Ana Pérez");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos/148")).toHaveLength(1));
    const enviado = cuerpos(fetchMock, "/pedidos/148")[0];
    expect(enviado).toMatchObject({ destinatario: { nombre: "Ana Pérez" } });
    expect(enviado).not.toHaveProperty("pesoKg");
  });

  it("valida antes de enviar y muestra el error del servidor", async () => {
    const { fetchMock } = montar(undefined, { "PATCH /pedidos/148": { status: 409, cuerpo: { error: "La ruta ya cerró: solo se pueden cambiar quién recibe y la descripción" } } });
    const nombre = await screen.findByLabelText("Nombre de quien recibe");
    await userEvent.clear(nombre);
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(screen.getByText("Escribe el nombre de quien recibe")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos/148")).toHaveLength(0);
    await userEvent.type(nombre, "Ana");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("La ruta ya cerró: solo se pueden cambiar quién recibe y la descripción")).toBeTruthy();
  });

  it("un pedido que ya no se puede editar lo dice", async () => {
    montar(pedidoFalso({ estado: "EN_TRANSITO" }));
    expect(await screen.findByText("Este pedido ya no se puede editar.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull();
  });
});
