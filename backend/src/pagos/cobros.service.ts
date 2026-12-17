import { prisma } from "../db.js";
import { EstadoFactura, EstadoRuta } from "../core/estados.js";
import { AppError } from "../http/errores.js";
import { serializar } from "../lib/serializar.js";
import { obtenerPasarela } from "./pasarela.js";
import { registrarError, registrarEvento } from "../lib/registro.js";
import { avisarEnCampana, pad4 } from "../notificaciones/notificaciones.service.js";

export const COBRABLES: string[] = [EstadoFactura.EMITIDA, EstadoFactura.PENDIENTE_PAGO];

const conTarjeta = {
  pedido: { select: { creadoPor: { select: { empresa: { select: { tarjetas: { where: { predeterminada: true }, select: { token: true, marca: true, ultimos4: true } } } } } } } },
};

const avisarRechazo = (pedidoId: number, motivo: string) =>
  avisarEnCampana({ pedidoId, tipo: "COBRO_RECHAZADO", mensaje: `No se pudo cobrar el pedido PED-${pad4(pedidoId)}: ${motivo}`, ahora: new Date() });

// Sin tarjeta predeterminada no hay a qué cobrar: queda pendiente y el cliente reintenta tras registrar una.
async function sinTarjeta(facturaId: number, pedidoId: number): Promise<never> {
  await prisma.factura.update({ where: { id: facturaId }, data: { estado: EstadoFactura.PENDIENTE_PAGO } });
  await avisarRechazo(pedidoId, "no hay una tarjeta predeterminada: registra una y reintenta desde el recibo");
  throw new AppError(409, "La empresa no tiene una tarjeta predeterminada");
}

async function cobrar(facturaId: number, simularFallo: boolean): Promise<boolean> {
  const f = await prisma.factura.findUniqueOrThrow({ where: { id: facturaId }, include: conTarjeta });
  if (!COBRABLES.includes(f.estado)) throw new AppError(409, "La factura no tiene un cobro pendiente");
  const [tarjeta] = f.pedido.creadoPor.empresa.tarjetas;
  if (!tarjeta) return sinTarjeta(facturaId, f.pedidoId);
  const r = await obtenerPasarela().cobrar({ facturaId, monto: f.total.toNumber(), token: tarjeta.token, simularFallo });
  // Pago guarda el último intento (factura 1 : 0..1 pago).
  const pago = { monto: f.total, metodo: `${tarjeta.marca} •••• ${tarjeta.ultimos4}`, referencia: r.referencia, estado: r.aprobado ? "APROBADO" : "RECHAZADO", fecha: new Date() };
  await prisma.$transaction([
    prisma.pago.upsert({ where: { facturaId }, create: { facturaId, ...pago }, update: pago }),
    prisma.factura.update({ where: { id: facturaId }, data: { estado: r.aprobado ? EstadoFactura.PAGADA : EstadoFactura.PENDIENTE_PAGO } }),
  ]);
  if (!r.aprobado) await avisarRechazo(f.pedidoId, "la pasarela rechazó la tarjeta: reintenta desde el recibo");
  registrarEvento("factura_cobrada", { factura: facturaId, monto: f.total.toNumber(), aprobado: r.aprobado, referencia: r.referencia });
  return r.aprobado;
}

/** Cobra la factura a la tarjeta predeterminada de la empresa; si se rechaza queda PENDIENTE_PAGO. Por la cola para no cobrar dos veces. */
export const cobrarFactura = (facturaId: number, opciones: { simularFallo?: boolean } = {}): Promise<boolean> =>
  serializar(() => cobrar(facturaId, opciones.simularFallo ?? false));

/** Al completar la ruta se cobran sus facturas. Un fallo solo se registra: la entrega ya quedó y el cliente puede reintentar. */
export async function cobrarRutaCompletada(rutaId: number): Promise<void> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId }, select: { estado: true } });
  if (ruta?.estado !== EstadoRuta.COMPLETADA) return;
  const facturas = await prisma.factura.findMany({ where: { pedido: { rutaId }, estado: { in: COBRABLES } }, select: { id: true } });
  for (const { id } of facturas) {
    try {
      await cobrarFactura(id);
    } catch (e) {
      registrarError(`No se pudo cobrar la factura ${id}:`, e instanceof Error ? e.message : e);
    }
  }
}

/** AP: facturas por cobrar y cobradas, las más viejas primero. EMITIDA: la ruta aún no se completa; PENDIENTE_PAGO: la pasarela
 *  rechazó el cobro o la empresa no tiene tarjeta (el cliente puede reintentar); PAGADA: ultimoIntento es la fecha del pago. */
export async function facturasPorCobrar() {
  const filas = await prisma.factura.findMany({
    where: { estado: { in: [...COBRABLES, EstadoFactura.PAGADA] } }, orderBy: [{ emitidaEn: "asc" }, { id: "asc" }],
    include: { pedido: { select: { creadoPor: { select: { empresaId: true, empresa: { select: { nombre: true } } } } } }, pago: { select: { fecha: true } } },
  });
  return filas.map((f) => ({
    id: f.id, pedidoId: f.pedidoId, empresa: f.pedido.creadoPor.empresa.nombre, empresaId: f.pedido.creadoPor.empresaId, total: f.total.toNumber(), estado: f.estado,
    emitidaEn: f.emitidaEn.toISOString(), ultimoIntento: f.pago?.fecha.toISOString() ?? null,
  }));
}
