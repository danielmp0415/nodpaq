import { expect, it } from "vitest";
import { pdfDeFactura } from "../src/core/pedidos/factura.pdf.js";
import type { FacturaDTO } from "../src/core/pedidos/pedidos.factura.js";

const punto = (direccion: string) => ({ direccion, provincia: "Santo Domingo", lat: 18.5, lng: -69.9 });
const factura = (direccion: string): FacturaDTO => ({
  numero: "REC-0142", ncf: "B0100000142", emitidaEn: "2026-12-13T22:00:00Z", empresa: { nombre: "Distribuidora Caribe, SRL", rnc: "101234567" },
  tarjeta: null, ruta: null, estado: "EMITIDA", pago: null,
  pedido: {
    id: 142, sucursal: null, creadoPor: { id: 1, nombre: "Kelvin Sosa" }, origen: punto(direccion), destino: punto(direccion),
    pesoKg: 1200, volumenM3: 6.5, bultos: 6, fechaRecogida: "2026-12-15",
  } as FacturaDTO["pedido"],
  desglose: { distanciaPedidoKm: 18.4, tonKm: 0, costoRuta: 8450, participacion: 0.42, precio: 3563.37, precioIndividual: 6000, ahorro: 2436.63, itbis: 641.41, total: 4204.78 },
});
const paginas = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length;

it.each([["corta", "Villa Mella, SDN"], ["de 200 caracteres", "AVENIDA LOS PROCERES ".repeat(10).slice(0, 200)]])(
  "la factura con una dirección %s cabe en una página", async (_, direccion) => {
    expect(paginas(await pdfDeFactura(factura(direccion)))).toBe(1);
  },
);
