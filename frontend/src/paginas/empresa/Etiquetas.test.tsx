import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PedidoDTO, Rol } from "../../api/tipos";
import { montarConApi } from "../../test/montar";
import { pedidoFalso } from "../../test/pedido";

const organizacion = { tipo: "EMPRESA" as const, id: 1, nombre: "Distribuidora Ozama", rnc: "1", contacto: null, correo: null, estado: "ACTIVA" };
const montar = (pedido: Partial<PedidoDTO> = {}, { rol, ruta }: { rol: Rol; ruta: string } = { rol: "CLIENTE", ruta: "/empresa/pedidos/148/etiquetas" }) =>
  montarConApi({ rol, ruta, perfil: { organizacion }, api: { "GET /pedidos/148": { cuerpo: pedidoFalso(pedido) } } });
const etiquetas = async () => within(await screen.findByRole("list", { name: "Etiquetas" })).getAllByRole("listitem");

describe("Etiquetas del pedido", () => {
  afterEach(() => vi.restoreAllMocks());

  it("una etiqueta por bulto con los datos del viaje y sin el código de entrega", async () => {
    montar({ bultos: 3 });
    const todas = await etiquetas();
    expect(todas).toHaveLength(3);
    const segunda = within(todas[1]);
    for (const texto of ["Bulto 2 de 3", "PED-0148", "Distribuidora Ozama", "Villa Mella, Santo Domingo Norte", "Calle del Sol 5, Santiago", "Vie 20 nov 2026", "800 kg", "3 m³"]) {
      expect(segunda.getByText(texto)).toBeTruthy();
    }
    expect(segunda.getByRole("img", { name: "FullRoad" })).toBeTruthy();
    expect(document.body.textContent).not.toContain("123456");
  });

  it("imprime y cambia el tamaño de página según el formato", async () => {
    const imprimir = vi.spyOn(window, "print").mockImplementation(() => {});
    montar({ bultos: 1 });
    await etiquetas();
    expect(document.body.innerHTML).toContain("size: 100mm 150mm");
    await userEvent.selectOptions(screen.getByLabelText("Formato"), "Hoja carta (4 por hoja)");
    expect(document.body.innerHTML).toContain("size: letter");
    await userEvent.click(screen.getByRole("button", { name: "Imprimir etiqueta" }));
    expect(imprimir).toHaveBeenCalledOnce();
  });

  it("más de 100 bultos se imprimen por tandas", async () => {
    montar({ bultos: 205 });
    expect(await etiquetas()).toHaveLength(100);
    await userEvent.selectOptions(screen.getByLabelText("Bultos"), "201 a 205");
    const ultimas = await etiquetas();
    expect(ultimas).toHaveLength(5);
    expect(within(ultimas[4]).getByText("Bulto 205 de 205")).toBeTruthy();
  });

  it.each(["ENTREGADO", "CANCELADO"] as const)("un pedido %s ya no tiene etiquetas", async (estado) => {
    montar({ estado });
    expect(await screen.findByText(/disponibles hasta que el pedido se entrega o se cancela/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Etiquetas" })).toBeNull();
  });

  it("la pestaña es solo de la empresa cliente", async () => {
    montar({}, { rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos/148" });
    expect(await screen.findByRole("link", { name: "Recibo" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Etiquetas" })).toBeNull();
  });
});
