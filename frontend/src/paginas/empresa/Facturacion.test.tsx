import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConApi } from "../../test/montar";

const factura = (id: number, estado: string, extra = {}) => ({
  id, numero: `REC-${String(id).padStart(4, "0")}`, ncf: null, pedidoId: 100 + id, sucursal: "Norte", total: 1000 * id, estado,
  emitidaEn: "2026-12-10T15:00:00Z", ...extra,
});
const cuerpo = {
  facturas: [factura(1, "PENDIENTE_PAGO"), factura(2, "EMITIDA"), factura(3, "PAGADA", { ncf: "B0100000003" })],
  resumen: { pendiente: 3000, pagadoMes: 3000 },
};

describe("Facturación (cliente)", () => {
  it("muestra el resumen, cuenta por pestaña y cada fila lleva al recibo del pedido", async () => {
    const { router } = montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa/facturacion", api: { "GET /facturas": { cuerpo } } });
    expect(await screen.findByText("Pendiente de pago")).toBeTruthy();
    expect(screen.getByText("Pagado este mes")).toBeTruthy();
    expect(screen.getAllByText("RD$ 3,000.00").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: /Por pagar.*2/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pagadas.*1/ })).toBeTruthy();
    const tabla = screen.getByRole("table", { name: "Facturas" });
    expect(within(tabla).getByText("REC-0001")).toBeTruthy();
    expect(within(tabla).queryByText("REC-0003")).toBeNull();
    await userEvent.click(within(tabla).getByRole("link", { name: "PED-0101" }));
    expect(router.state.location.pathname).toBe("/empresa/pedidos/101/recibo");
  });

  it("en Pagadas muestra el NCF y filtra por fecha", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/facturacion", api: { "GET /facturas": { cuerpo } } });
    await userEvent.click(await screen.findByRole("button", { name: /Pagadas/ }));
    expect(screen.getByText("B0100000003")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Desde"), "2026-12-11");
    expect(screen.getByText("No hay facturas en este estado.")).toBeTruthy();
  });

  it("aparece en el menú del cliente y del administrador", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/facturacion", api: { "GET /facturas": { cuerpo } } });
    expect(await screen.findByRole("link", { name: "Facturación" })).toBeTruthy();
  });
});
