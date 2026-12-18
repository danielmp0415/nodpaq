import type { Prisma, Ruta } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { serializar } from "../../lib/serializar.js";
import { cobrarFactura } from "../../pagos/cobros.service.js";
import { cobrarYLiquidarRuta } from "../../pagos/liquidaciones.service.js";
import { siguienteNcf } from "../../pagos/ncf.js";
import { datosFactura } from "../../ruteo/cierre.service.js";
import { guardarRutaAbierta, rutaSinPedido, type RutaArmada } from "../../ruteo/consolidacion.service.js";
import { guardarHoras, nuevoHorario, type HorarioPendiente } from "../../ruteo/reasignacion.service.js";
import { completarSiTermino, horasDeRecogida } from "../../ruteo/rutas.consultas.js";
import { olvidarPosicion } from "../../ruteo/seguimiento.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoFactura, EstadoPedido, EstadoRuta } from "../estados.js";
import { CANCELABLES, cargoCancelacion, type Cargo } from "./cancelacion.js";
import { datosRuteo, pedidosDeRuta } from "./pedidos.consultas.js";
import { obtenerPedidoVisible, type PedidoDTO } from "./pedidos.service.js";
import { registrarError } from "../../lib/registro.js";
import { avisarEnCampana, pad4 } from "../../notificaciones/notificaciones.service.js";
import { dejarAvisoDeRuta } from "../../notificaciones/transportista.service.js";

/** Cómo queda la ruta sin el pedido; `null` en `abierta`/`horario` = no le quedan pedidos. */
type Ajuste = { ruta: Ruta; abierta?: RutaArmada | null; horario?: HorarioPendiente | null };

/** Lecturas y Google Maps fuera de la transacción: abierta se reoptimiza y recotiza; cerrada solo recalcula horas pendientes. */
export async function prepararRuta(ruta: Ruta, pedidoId: number): Promise<Ajuste> {
  if (ruta.estado === EstadoRuta.ABIERTA) return { ruta, abierta: await rutaSinPedido(ruta, pedidoId) };
  const ids = (await pedidosDeRuta(ruta.id)).filter((id) => id !== pedidoId);
  if (ids.length === 0) return { ruta, horario: null };
  const ultima = await prisma.paradaRuta.findFirst({ where: { pedidoId: { in: ids }, horaReal: { not: null } }, orderBy: { horaReal: "desc" } });
  return { ruta, horario: await nuevoHorario(await datosRuteo(ids), ultima?.horaReal ?? ruta.fechaSalida) };
}

export async function ajustarRuta(tx: Prisma.TransactionClient, a: Ajuste, ahora: Date): Promise<void> {
  if (a.abierta === null || a.horario === null) {
    await tx.ruta.update({ where: { id: a.ruta.id }, data: { estado: EstadoRuta.CANCELADA } });
    await olvidarPosicion(tx, a.ruta.id);
  } else if (a.abierta) {
    await guardarRutaAbierta(tx, a.ruta.id, a.abierta);
  } else if (a.horario) {
    await tx.ruta.update({ where: { id: a.ruta.id }, data: { llegadaEstimada: a.horario.llegada } });
    await guardarHoras(tx, a.horario);
    await completarSiTermino(tx, a.ruta.id, ahora); // los demás ya estaban entregados: no habrá otra entrega que la complete
  }
}

/** La factura del pedido pasa a ser el cargo por cancelar; sin cargo, la que hubiera queda ANULADA. */
async function facturarCargo(tx: Prisma.TransactionClient, { pedidoId, cargo, ahora }: { pedidoId: number; cargo: Cargo; ahora: Date }): Promise<number | null> {
  // shortcut: sin reembolsos; una factura ya pagada no se reemplaza por el cargo (se perdería el pago y se cobraría de nuevo).
  const previa = await tx.factura.findUnique({ where: { pedidoId }, select: { estado: true } });
  if (previa?.estado === EstadoFactura.PAGADA) throw new AppError(409, "El pedido ya está pagado: no se puede cancelar");
  if (cargo.monto === 0) {
    await tx.factura.updateMany({ where: { pedidoId }, data: { estado: EstadoFactura.ANULADA } });
    return null;
  }
  const datos = datosFactura(pedidoId, cargo.monto, ahora);
  if (previa) return (await tx.factura.update({ where: { pedidoId }, data: datos })).id; // conserva su NCF
  return (await tx.factura.create({ data: { ...datos, ncf: await siguienteNcf(tx, ahora) } })).id;
}

async function cargoActual(pedidoId: number, ahora: Date): Promise<{ cargo: Cargo; ruta: Ruta | null }> {
  const p = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId }, include: { ruta: true } });
  if (p.estado === EstadoPedido.CANCELADO) throw new AppError(409, "El pedido ya está cancelado");
  const situacion = {
    estado: p.estado, precio: p.precioCotizado?.toNumber() ?? 0, fechaRecogida: p.fechaRecogida,
    rutaIniciada: p.ruta?.estado === EstadoRuta.EN_CURSO, recogida: (await horasDeRecogida([pedidoId])).get(pedidoId),
  };
  const cargo = cargoCancelacion(situacion, ahora);
  if (!cargo) throw new AppError(409, "La carga ya fue recogida: el pedido no se puede cancelar");
  return { cargo, ruta: p.ruta };
}

async function cancelar(pedidoId: number, ahora: Date): Promise<{ cargo: Cargo; facturaId: number | null; ruta: Ruta | null }> {
  const { cargo, ruta } = await cargoActual(pedidoId, ahora);
  const ajuste = ruta ? await prepararRuta(ruta, pedidoId) : null;
  return prisma.$transaction(async (tx) => {
    // El conductor pudo recogerlo mientras tanto (la recogida no pasa por la cola).
    const { count } = await tx.pedido.updateMany({
      where: { id: pedidoId, estado: { in: CANCELABLES } }, data: { estado: EstadoPedido.CANCELADO, rutaId: null },
    });
    if (count !== 1) throw new AppError(409, "La carga ya fue recogida: el pedido no se puede cancelar");
    await tx.paradaRuta.deleteMany({ where: { pedidoId } });
    if (ajuste) await ajustarRuta(tx, ajuste, ahora);
    return { cargo, ruta, facturaId: await facturarCargo(tx, { pedidoId, cargo, ahora }) };
  });
}

/** RF-06.7: una ruta abierta aún no tiene a nadie asignado a quien avisar. */
async function avisarSalida(ruta: Ruta, pedidoId: number): Promise<void> {
  if (ruta.estado === EstadoRuta.ABIERTA) return;
  await dejarAvisoDeRuta(ruta, { tipo: "PEDIDO_CANCELADO", asunto: `Pedido PED-${pad4(pedidoId)} cancelado: sale de la ruta R-${pad4(ruta.id)}` });
}

/** El cliente cancela su pedido (mientras no se haya recogido). El cargo se cobra en el momento; si la pasarela
 * lo rechaza, la factura queda PENDIENTE_PAGO y se reintenta desde el recibo. */
export async function cancelarPedido(u: UsuarioSesion, pedidoId: number, ahora = new Date()): Promise<{ pedido: PedidoDTO; cargo: Cargo }> {
  await obtenerPedidoVisible(u, pedidoId);
  const { cargo, facturaId, ruta } = await serializar(() => cancelar(pedidoId, ahora));
  const conCargo = cargo.monto > 0 ? ` con un cargo de RD$ ${cargo.monto.toFixed(2)}` : " sin cargo";
  await avisarEnCampana({ pedidoId, tipo: "CANCELACION", mensaje: `Pedido PED-${pad4(pedidoId)} cancelado${conCargo}`, ahora });
  if (facturaId !== null) {
    try {
      await cobrarFactura(facturaId);
    } catch (e) {
      registrarError(`No se pudo cobrar el cargo de cancelación del pedido ${pedidoId}:`, e instanceof Error ? e.message : e);
    }
  }
  if (ruta) await avisarSalida(ruta, pedidoId);
  if (ruta) await cobrarYLiquidarRuta(ruta.id);
  return { pedido: await obtenerPedidoVisible(u, pedidoId), cargo };
}
