import { prisma } from "../../db.js";
import { facturaDePedido } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { obtenerPedidoVisible } from "./pedidos.service.js";

/** Core verifica el alcance (404) y arma el DTO con la factura y la ruta que da ruteo. */
export async function facturaDelPedido(u: UsuarioSesion, pedidoId: number) {
  const pedido = await obtenerPedidoVisible(u, pedidoId);
  const f = await facturaDePedido(pedidoId, pedido.rutaId);
  const { distanciaCompartidaKm, creadoPor } = await prisma.pedido.findUniqueOrThrow({
    where: { id: pedidoId },
    select: { distanciaCompartidaKm: true, creadoPor: { select: { empresa: { select: { nombre: true, rnc: true } } } } },
  });
  return {
    numero: f.numero, emitidaEn: f.emitidaEn.toISOString(), pedido, empresa: creadoPor.empresa, ruta: f.ruta,
    desglose: {
      distanciaPedidoKm: distanciaCompartidaKm?.toNumber() ?? 0, tonKm: pedido.tonKm, costoRuta: f.costoRuta,
      participacion: pedido.participacion, precio: f.subtotal, precioIndividual: pedido.precioIndividual,
      ahorro: pedido.ahorro, itbis: f.itbis, total: f.total,
    },
  };
}
export type FacturaDTO = Awaited<ReturnType<typeof facturaDelPedido>>;
