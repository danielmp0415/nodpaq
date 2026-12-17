import { z } from "zod";
import { prisma } from "../db.js";
import { filtroPedidos } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { EstadoFactura } from "../core/estados.js";
import { aHoraLocal, esquemaFecha, inicioDeMes, parsearFecha } from "../lib/fechas.js";
import { round2 } from "../ruteo/pricing.js";

export const esquemaFiltroFacturas = z.object({
  estado: z.enum([EstadoFactura.EMITIDA, EstadoFactura.PENDIENTE_PAGO, EstadoFactura.PAGADA]).optional(),
  desde: esquemaFecha.optional(), hasta: esquemaFecha.optional(),
});
export type FiltroFacturas = z.infer<typeof esquemaFiltroFacturas>;

/** Días locales completos: `hasta` incluye todo ese día. */
const rango = ({ desde, hasta }: FiltroFacturas) => ({
  ...(desde && { gte: aHoraLocal(parsearFecha(desde), 0) }),
  ...(hasta && { lt: aHoraLocal(parsearFecha(hasta), 24) }),
});

const sumar = (filas: { total: { toNumber(): number } }[]) => round2(filas.reduce((s, f) => s + f.total.toNumber(), 0));

/** Lo pendiente (EMITIDA o rechazada) y lo pagado este mes, sin filtros: van arriba de la tabla. */
async function resumen(u: UsuarioSesion, ahora: Date) {
  const pedido = filtroPedidos(u);
  const [pendientes, pagadas] = await Promise.all([
    prisma.factura.findMany({ where: { pedido, estado: { in: [EstadoFactura.EMITIDA, EstadoFactura.PENDIENTE_PAGO] } }, select: { total: true } }),
    prisma.factura.findMany({ where: { pedido, estado: EstadoFactura.PAGADA, pago: { fecha: { gte: inicioDeMes(ahora) } } }, select: { total: true } }),
  ]);
  return { pendiente: sumar(pendientes), pagadoMes: sumar(pagadas) };
}

/** Facturas del cliente (RF-04.3): el AC las de toda la empresa, el CL las de su sucursal; las ANULADA no se muestran. */
export async function facturasDelCliente(u: UsuarioSesion, filtro: FiltroFacturas, ahora = new Date()) {
  const filas = await prisma.factura.findMany({
    where: {
      pedido: filtroPedidos(u), estado: filtro.estado ?? { not: EstadoFactura.ANULADA },
      ...((filtro.desde || filtro.hasta) && { emitidaEn: rango(filtro) }),
    },
    include: { pedido: { select: { creadoPor: { select: { sucursal: { select: { nombre: true } } } } } } },
    orderBy: [{ emitidaEn: "desc" }, { id: "desc" }],
  });
  const facturas = filas.map((f) => ({
    id: f.id, numero: `REC-${String(f.id).padStart(4, "0")}`, ncf: f.ncf, pedidoId: f.pedidoId,
    sucursal: f.pedido.creadoPor.sucursal?.nombre ?? null, total: f.total.toNumber(), estado: f.estado, emitidaEn: f.emitidaEn.toISOString(),
  }));
  return { facturas, resumen: await resumen(u, ahora) };
}
