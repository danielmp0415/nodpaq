import { prisma } from "../db.js";
import { EstadoFactura, EstadoRuta } from "../core/estados.js";
import { AppError } from "../http/errores.js";
import { serializar } from "../lib/serializar.js";
import { liquidarRuta } from "./liquidaciones.service.js";
import { obtenerPasarela } from "./pasarela.js";

const COBRABLES: string[] = [EstadoFactura.EMITIDA, EstadoFactura.PENDIENTE_PAGO];

const conTarjeta = {
  pedido: { select: { creadoPor: { select: { empresa: { select: { tarjetas: { where: { predeterminada: true }, select: { token: true, marca: true, ultimos4: true } } } } } } } },
};

// Sin tarjeta predeterminada no hay a qué cobrar: queda pendiente y el cliente reintenta tras registrar una.
async function sinTarjeta(facturaId: number): Promise<never> {
  await prisma.factura.update({ where: { id: facturaId }, data: { estado: EstadoFactura.PENDIENTE_PAGO } });
  throw new AppError(409, "La empresa no tiene una tarjeta predeterminada");
}

async function cobrar(facturaId: number, simularFallo: boolean): Promise<boolean> {
  const f = await prisma.factura.findUniqueOrThrow({ where: { id: facturaId }, include: conTarjeta });
  if (!COBRABLES.includes(f.estado)) throw new AppError(409, "La factura no tiene un cobro pendiente");
  const [tarjeta] = f.pedido.creadoPor.empresa.tarjetas;
  if (!tarjeta) return sinTarjeta(facturaId);
  const r = await obtenerPasarela().cobrar({ facturaId, monto: f.total.toNumber(), token: tarjeta.token, simularFallo });
  // Pago guarda el último intento (factura 1 : 0..1 pago).
  const pago = { monto: f.total, metodo: `${tarjeta.marca} •••• ${tarjeta.ultimos4}`, referencia: r.referencia, estado: r.aprobado ? "APROBADO" : "RECHAZADO", fecha: new Date() };
  await prisma.$transaction([
    prisma.pago.upsert({ where: { facturaId }, create: { facturaId, ...pago }, update: pago }),
    prisma.factura.update({ where: { id: facturaId }, data: { estado: r.aprobado ? EstadoFactura.PAGADA : EstadoFactura.PENDIENTE_PAGO } }),
  ]);
  return r.aprobado;
}

/** Cobra la factura a la tarjeta predeterminada de la empresa; si se rechaza queda PENDIENTE_PAGO. Por la cola para no cobrar dos veces. */
export const cobrarFactura = (facturaId: number, opciones: { simularFallo?: boolean } = {}): Promise<boolean> =>
  serializar(() => cobrar(facturaId, opciones.simularFallo ?? false));

/** Al completar la ruta se cobran sus facturas y se liquida al transportista. Un fallo solo se registra: la entrega ya quedó. */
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
  // Se le debe al transportista aunque algún cobro quede pendiente: ese riesgo es de la plataforma.
  await liquidarRuta(rutaId).catch((e: unknown) => console.error(`No se pudo liquidar la ruta ${rutaId}:`, e instanceof Error ? e.message : e));
}
