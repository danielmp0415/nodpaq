import { cobrarFactura } from "../../pagos/cobros.service.js";
import { prisma } from "../../db.js";
import { facturaDePedido } from "../../ruteo/rutas.consultas.js";
import { AppError } from "../../http/errores.js";
import { EstadoPedido } from "../estados.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { obtenerPedidoVisible } from "./pedidos.service.js";

// La tarjeta a la que se cobra (solo marca y últimos 4), para que la pasarela la muestre.
const tarjetaACobrar = { where: { predeterminada: true }, select: { marca: true, ultimos4: true } };

/** Core verifica el alcance (404) y arma el DTO con la factura y la ruta que da ruteo. */
export async function facturaDelPedido(u: UsuarioSesion, pedidoId: number) {
  const pedido = await obtenerPedidoVisible(u, pedidoId);
  const f = await facturaDePedido(pedidoId, pedido.rutaId);
  const { distanciaCompartidaKm, creadoPor } = await prisma.pedido.findUniqueOrThrow({
    where: { id: pedidoId },
    select: { distanciaCompartidaKm: true, creadoPor: { select: { empresa: { select: { nombre: true, rnc: true, tarjetas: tarjetaACobrar } } } } },
  });
  return {
    numero: f.numero, emitidaEn: f.emitidaEn.toISOString(), pedido, empresa: { nombre: creadoPor.empresa.nombre, rnc: creadoPor.empresa.rnc }, tarjeta: creadoPor.empresa.tarjetas[0] ?? null, ruta: f.ruta, estado: f.estado,
    pago: f.pago && { ...f.pago, fecha: f.pago.fecha.toISOString() },
    desglose: {
      distanciaPedidoKm: distanciaCompartidaKm?.toNumber() ?? 0, tonKm: pedido.tonKm, costoRuta: f.costoRuta,
      participacion: pedido.participacion, precio: f.subtotal, precioIndividual: pedido.precioIndividual,
      ahorro: pedido.ahorro, itbis: f.itbis, total: f.total,
    },
  };
}
export type FacturaDTO = Awaited<ReturnType<typeof facturaDelPedido>>;

/** Reintento de pago desde la pantalla de la pasarela simulada; devuelve la factura con su nuevo estado. */
export async function pagarFactura(u: UsuarioSesion, pedidoId: number, simularFallo: boolean): Promise<FacturaDTO> {
  const pedido = await obtenerPedidoVisible(u, pedidoId);
  // Antes de la entrega la factura se cobra sola al completar la ruta. Pagar antes permitía sacarla de ese
  // cobro (con un intento fallido) o cancelar un pedido ya pagado y que se reescribiera su factura.
  if (pedido.estado !== EstadoPedido.ENTREGADO && pedido.estado !== EstadoPedido.CANCELADO) throw new AppError(409, "La factura se cobra al completar la ruta");
  const { id } = await facturaDePedido(pedidoId, pedido.rutaId);
  await cobrarFactura(id, { simularFallo });
  return facturaDelPedido(u, pedidoId);
}
