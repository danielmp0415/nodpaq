import { prisma } from "../db.js";
import { EstadoFactura, EstadoRuta } from "../core/estados.js";
import { AppError } from "../http/errores.js";
import { serializar } from "../lib/serializar.js";
import { obtenerPasarela } from "./pasarela.js";
import { tarjetaPredeterminada } from "./tarjetas.service.js";

const COBRABLES: string[] = [EstadoFactura.EMITIDA, EstadoFactura.PENDIENTE_PAGO];

type Tarjeta = { token: string; marca: string; ultimos4: string };

// Sin tarjeta predeterminada el intento queda rechazado: el cliente registra una y reintenta desde el recibo.
const intentar = (cobro: { facturaId: number; monto: number; simularFallo: boolean }, t: Tarjeta | null) =>
  t ? obtenerPasarela().cobrar({ ...cobro, token: t.token }) : Promise.resolve({ aprobado: false, referencia: null });

async function cobrar(facturaId: number, simularFallo: boolean): Promise<boolean> {
  const f = await prisma.factura.findUniqueOrThrow({ where: { id: facturaId }, include: { pedido: { select: { creadoPor: { select: { empresaId: true } } } } } });
  if (!COBRABLES.includes(f.estado)) throw new AppError(409, "La factura no tiene un cobro pendiente");
  const tarjeta = await tarjetaPredeterminada(f.pedido.creadoPor.empresaId);
  const r = await intentar({ facturaId, monto: f.total.toNumber(), simularFallo }, tarjeta);
  // Pago guarda el último intento (factura 1 : 0..1 pago).
  const metodo = tarjeta ? `${tarjeta.marca} •••• ${tarjeta.ultimos4}` : "SIN TARJETA";
  const pago = { monto: f.total, metodo, referencia: r.referencia, estado: r.aprobado ? "APROBADO" : "RECHAZADO", fecha: new Date() };
  await prisma.$transaction([
    prisma.pago.upsert({ where: { facturaId }, create: { facturaId, ...pago }, update: pago }),
    prisma.factura.update({ where: { id: facturaId }, data: { estado: r.aprobado ? EstadoFactura.PAGADA : EstadoFactura.PENDIENTE_PAGO } }),
  ]);
  return r.aprobado;
}

/** Cobra la factura a la tarjeta predeterminada de la empresa; si se rechaza queda PENDIENTE_PAGO. Por la cola para no cobrar dos veces. */
export const cobrarFactura = (facturaId: number, opciones: { simularFallo?: boolean } = {}): Promise<boolean> =>
  serializar(() => cobrar(facturaId, opciones.simularFallo ?? false));

/** Al completar la ruta se cobran sus facturas. Un fallo solo se registra: la entrega ya quedó y el cliente puede reintentar. */
export async function cobrarRutaCompletada(rutaId: number): Promise<void> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId }, select: { estado: true } });
  if (ruta?.estado !== EstadoRuta.COMPLETADA) return;
  const facturas = await prisma.factura.findMany({ where: { pedido: { rutaId }, estado: EstadoFactura.EMITIDA }, select: { id: true } });
  for (const { id } of facturas) {
    try {
      await cobrarFactura(id);
    } catch (e) {
      console.error(`No se pudo cobrar la factura ${id}:`, e instanceof Error ? e.message : e);
    }
  }
}
