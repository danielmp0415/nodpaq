import type { Prisma } from "@prisma/client";
import { config } from "../config.js";
import { EstadoLiquidacion } from "../core/estados.js";
import { prisma } from "../db.js";
import { enviarCorreo } from "../lib/correo.js";
import { serializar } from "../lib/serializar.js";
import { obtenerPasarela } from "./pasarela.js";

const dinero = (n: number) => Math.round(n * 100) / 100;

/** Al completar la ruta: bruto = subtotales de sus facturas (sin ITBIS; los cancelados ya no son de la ruta). Una sola vez por ruta. */
export async function liquidarRuta(rutaId: number): Promise<void> {
  const [ruta, { _sum }] = await Promise.all([
    prisma.ruta.findUniqueOrThrow({ where: { id: rutaId }, select: { camion: { select: { transportistaId: true } } } }),
    prisma.factura.aggregate({ where: { pedido: { rutaId } }, _sum: { subtotal: true } }),
  ]);
  const bruto = _sum.subtotal?.toNumber() ?? 0;
  const comision = dinero(bruto * config.comision);
  const data = { rutaId, transportistaId: ruta.camion.transportistaId, montoBruto: bruto, comision, montoNeto: dinero(bruto - comision), estado: EstadoLiquidacion.PENDIENTE };
  await prisma.liquidacion.upsert({ where: { rutaId }, create: data, update: {} });
}

const incluir = {
  ruta: { select: { fechaSalida: true, camionPlaca: true } },
  transportista: { select: { id: true, nombre: true, correo: true, cuentaBancaria: true } },
} satisfies Prisma.LiquidacionInclude;
type Fila = Prisma.LiquidacionGetPayload<{ include: typeof incluir }>;

const dto = (l: Fila) => ({
  id: l.id, rutaId: l.rutaId, fechaRuta: l.ruta.fechaSalida.toISOString(), placa: l.ruta.camionPlaca,
  transportista: { id: l.transportista.id, nombre: l.transportista.nombre, tieneCuenta: l.transportista.cuentaBancaria !== null },
  bruto: l.montoBruto.toNumber(), comision: l.comision.toNumber(), neto: l.montoNeto.toNumber(),
  estado: l.estado, fecha: l.fecha?.toISOString() ?? null, referencia: l.referencia,
});
export type LiquidacionDTO = ReturnType<typeof dto>;

/** `transportistaId` limita a las de un transportista (su admin); sin él, todas (plataforma). */
export async function listarLiquidaciones(filtro: { transportistaId?: number; estado?: string }): Promise<LiquidacionDTO[]> {
  const filas = await prisma.liquidacion.findMany({ where: filtro, include: incluir, orderBy: { id: "desc" } });
  return filas.map(dto);
}

export type ResultadoPago = { pagadas: number; total: number; sinCuenta: string[]; fallidas: string[] };

async function avisar(filas: Fila[], pago: { monto: number; referencia: string }): Promise<void> {
  const { monto, referencia } = pago;
  const t = filas[0].transportista;
  if (!t.correo) return;
  const detalle = filas.map((l) => `Ruta R-${String(l.rutaId).padStart(4, "0")}: RD$ ${l.montoNeto.toFixed(2)}`).join("\n");
  const texto = `Transferimos RD$ ${monto.toFixed(2)} a tu cuenta terminada en ${t.cuentaBancaria?.slice(-4) ?? ""} (ref. ${referencia}).\n\n${detalle}`;
  // Un fallo del correo no deshace el pago: solo se registra.
  await enviarCorreo({ para: t.correo, asunto: "Te pagamos tus liquidaciones", texto }).catch((e: unknown) => console.error("No se pudo avisar la liquidación:", e));
}

/** Una transferencia por transportista con el neto de todas sus liquidaciones del grupo. */
async function pagarGrupo(filas: Fila[], r: ResultadoPago): Promise<void> {
  const t = filas[0].transportista;
  if (!t.cuentaBancaria) return void r.sinCuenta.push(t.nombre);
  const monto = dinero(filas.reduce((s, l) => s + l.montoNeto.toNumber(), 0));
  const pago = await obtenerPasarela().transferir({ transportistaId: t.id, monto, cuenta: t.cuentaBancaria }).catch(() => null);
  if (!pago?.aprobado) return void r.fallidas.push(t.nombre);
  await prisma.liquidacion.updateMany({
    where: { id: { in: filas.map((l) => l.id) }, estado: EstadoLiquidacion.PENDIENTE },
    data: { estado: EstadoLiquidacion.PAGADA, fecha: new Date(), referencia: pago.referencia },
  });
  r.pagadas += filas.length;
  r.total = dinero(r.total + monto);
  await avisar(filas, { monto, referencia: pago.referencia });
}

async function pagar(ids?: number[]): Promise<ResultadoPago> {
  const pendientes = await prisma.liquidacion.findMany({ where: { estado: EstadoLiquidacion.PENDIENTE, ...(ids && { id: { in: ids } }) }, include: incluir });
  const grupos = new Map<number, Fila[]>();
  for (const l of pendientes) grupos.set(l.transportistaId, [...(grupos.get(l.transportistaId) ?? []), l]);
  const r: ResultadoPago = { pagadas: 0, total: 0, sinCuenta: [], fallidas: [] };
  for (const filas of grupos.values()) await pagarGrupo(filas, r);
  return r;
}

/** Paga las liquidaciones pendientes (todas, o solo `ids`). Por la cola para no transferir dos veces. Sin cuenta bancaria quedan pendientes. */
export const pagarLiquidaciones = (ids?: number[]): Promise<ResultadoPago> => serializar(() => pagar(ids));
