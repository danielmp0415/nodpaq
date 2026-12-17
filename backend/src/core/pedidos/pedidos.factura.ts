import { cobrarFactura } from "../../pagos/cobros.service.js";
import { prisma } from "../../db.js";
import { facturaDePedido } from "../../ruteo/rutas.consultas.js";
import { AppError } from "../../http/errores.js";
import { EstadoPedido } from "../estados.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import type { Adjunto } from "../../lib/correo.js";
import { pad4 } from "../../notificaciones/notificaciones.service.js";
import { pdfDeFactura } from "./factura.pdf.js";
import { buscarPedidos, obtenerPedidoVisible, type PedidoDTO } from "./pedidos.service.js";

// La tarjeta a la que se cobra (solo marca y últimos 4), para que la pasarela la muestre.
const tarjetaACobrar = { where: { predeterminada: true }, select: { marca: true, ultimos4: true } };

/** Arma el DTO con la factura y la ruta que da ruteo. El alcance lo verifica quien llama. */
async function armarFactura(pedido: PedidoDTO) {
  const f = await facturaDePedido(pedido.id, pedido.rutaId);
  const { distanciaCompartidaKm, creadoPor } = await prisma.pedido.findUniqueOrThrow({
    where: { id: pedido.id },
    select: { distanciaCompartidaKm: true, creadoPor: { select: { empresa: { select: { nombre: true, rnc: true, tarjetas: tarjetaACobrar } } } } },
  });
  return {
    numero: f.numero, ncf: f.ncf, emitidaEn: f.emitidaEn.toISOString(), pedido, empresa: { nombre: creadoPor.empresa.nombre, rnc: creadoPor.empresa.rnc }, tarjeta: creadoPor.empresa.tarjetas.at(0) ?? null, ruta: f.ruta, estado: f.estado,
    pago: f.pago && { ...f.pago, fecha: f.pago.fecha.toISOString() },
    desglose: {
      distanciaPedidoKm: distanciaCompartidaKm?.toNumber() ?? 0, tonKm: pedido.tonKm, costoRuta: f.costoRuta,
      participacion: pedido.participacion, precio: f.subtotal, precioIndividual: pedido.precioIndividual,
      ahorro: pedido.ahorro, itbis: f.itbis, total: f.total,
    },
  };
}
export type FacturaDTO = Awaited<ReturnType<typeof armarFactura>>;

/** La factura de un pedido visible para el usuario; si no, 404. */
export const facturaDelPedido = async (u: UsuarioSesion, pedidoId: number): Promise<FacturaDTO> => armarFactura(await obtenerPedidoVisible(u, pedidoId));

type Pdf = { nombre: string; contenido: Buffer };
const adjuntoDe = async (factura: FacturaDTO): Promise<Pdf> =>
  ({ nombre: `Factura ${factura.numero} PED-${pad4(factura.pedido.id)}.pdf`, contenido: await pdfDeFactura(factura) });

/** La factura en PDF para el correo de entrega: la dispara el conductor, pero solo la recibe quien creó el pedido. */
export async function facturaAdjunta(pedidoId: number): Promise<{ factura: FacturaDTO; adjunto: Adjunto }> {
  const [pedido] = await buscarPedidos({ where: { id: pedidoId } });
  const factura = await armarFactura(pedido);
  return { factura, adjunto: await adjuntoDe(factura) };
}

/** El PDF de la factura de un pedido visible para el usuario (para descargarlo). */
export const pdfDelPedido = async (u: UsuarioSesion, pedidoId: number): Promise<Pdf> => adjuntoDe(await facturaDelPedido(u, pedidoId));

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
