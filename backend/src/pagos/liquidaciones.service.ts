import type { Prisma } from "@prisma/client";
import { EstadoLiquidacion, EstadoRuta } from "../core/estados.js";
import { prisma } from "../db.js";
import { enviarCorreo } from "../lib/correo.js";
import { crearCola } from "../lib/serializar.js";
import { mensajeDe, pad4 } from "../notificaciones/notificaciones.service.js";
import { dejarAviso } from "../notificaciones/transportista.service.js";
import { round2 } from "../ruteo/pricing.js";
import { cobrarRutaCompletada } from "./cobros.service.js";
import { repartir } from "./comision.js";
import { obtenerPasarela } from "./pasarela.js";
import { registrarError, registrarEvento } from "../lib/registro.js";

/** Bruto = subtotales de las facturas de la ruta (sin ITBIS; los cancelados ya no son de la ruta). Una sola vez por ruta. */
async function liquidarRuta(rutaId: number): Promise<void> {
  const [ruta, { _sum }] = await Promise.all([
    prisma.ruta.findUniqueOrThrow({ where: { id: rutaId }, select: { camion: { select: { transportistaId: true } } } }),
    prisma.factura.aggregate({ where: { pedido: { rutaId } }, _sum: { subtotal: true } }),
  ]);
  const bruto = _sum.subtotal?.toNumber() ?? 0;
  const { comision, neto } = repartir(bruto);
  const data = { rutaId, transportistaId: ruta.camion.transportistaId, montoBruto: bruto, comision, montoNeto: neto, estado: EstadoLiquidacion.PENDIENTE };
  await prisma.liquidacion.upsert({ where: { rutaId }, create: data, update: {} });
}

/** Liquida toda ruta COMPLETADA que aún no tenga liquidación: al completar una ruta y antes de pagar, así se repara cualquiera que faltara. */
export async function liquidarCompletadas(): Promise<void> {
  const rutas = await prisma.ruta.findMany({ where: { estado: EstadoRuta.COMPLETADA, liquidacion: null }, select: { id: true } });
  for (const { id } of rutas) await liquidarRuta(id);
}

/** Tras la última entrega o cancelación de la ruta (no hace nada si no quedó COMPLETADA): se cobra a los clientes y se le debe
 * al transportista aunque algún cobro quede pendiente (ese riesgo es de la plataforma). Si falla, la repara el próximo pago. */
export async function cobrarYLiquidarRuta(rutaId: number): Promise<void> {
  await cobrarRutaCompletada(rutaId);
  await liquidarCompletadas().catch((e: unknown) => registrarError("No se pudo liquidar la ruta:", mensajeDe(e)));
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
  fallo: l.falloEn ? { fecha: l.falloEn.toISOString(), motivo: l.motivoFallo ?? "" } : null,
});
export type LiquidacionDTO = ReturnType<typeof dto>;

/** `transportistaId` limita a las de un transportista (su admin); sin él, todas (plataforma). */
export async function listarLiquidaciones(filtro: { transportistaId?: number; estado?: string }): Promise<LiquidacionDTO[]> {
  const filas = await prisma.liquidacion.findMany({ where: filtro, include: incluir, orderBy: { id: "desc" } });
  return filas.map(dto);
}

export type ResultadoPago = { pagadas: number; total: number; sinCuenta: string[]; fallidas: string[] };
type Aviso = { filas: Fila[]; monto: number; referencia: string };
type Pagos = { r: ResultadoPago; avisos: Aviso[] };

async function avisar({ filas, monto, referencia }: Aviso): Promise<void> {
  const t = filas[0].transportista;
  await dejarAviso({ transportistaId: t.id }, { tipo: "LIQUIDACION", asunto: `Te pagamos RD$ ${monto.toFixed(2)} (ref. ${referencia})` });
  if (!t.correo) return;
  const detalle = filas.map((l) => `Ruta R-${pad4(l.rutaId)}: RD$ ${l.montoNeto.toFixed(2)}`).join("\n");
  const texto = `Transferimos RD$ ${monto.toFixed(2)} a tu cuenta terminada en ${t.cuentaBancaria?.slice(-4) ?? ""} (ref. ${referencia}).\n\n${detalle}`;
  // Un fallo del correo no deshace el pago: solo se registra.
  await enviarCorreo({ para: t.correo, asunto: "Te pagamos tus liquidaciones", texto }).catch((e: unknown) => registrarError("No se pudo avisar la liquidación:", mensajeDe(e)));
}

/** Una transferencia por transportista con el neto de todas sus liquidaciones del grupo. */
async function pagarGrupo(filas: Fila[], { r, avisos }: Pagos): Promise<void> {
  const t = filas[0].transportista;
  if (!t.cuentaBancaria) return void r.sinCuenta.push(t.nombre);
  const monto = round2(filas.reduce((s, l) => s + l.montoNeto.toNumber(), 0));
  const ids = { id: { in: filas.map((l) => l.id) }, estado: EstadoLiquidacion.PENDIENTE };
  const pago = await obtenerPasarela().transferir({ transportistaId: t.id, monto, cuenta: t.cuentaBancaria })
    .catch((e: unknown) => `Error de la pasarela: ${String(mensajeDe(e))}`);
  if (typeof pago === "string" || !pago.aprobado) {
    const motivo = typeof pago === "string" ? pago : `La pasarela rechazó la transferencia (ref. ${pago.referencia})`;
    await prisma.liquidacion.updateMany({ where: ids, data: { falloEn: new Date(), motivoFallo: motivo.slice(0, 120) } });
    return void r.fallidas.push(t.nombre);
  }
  await prisma.liquidacion.updateMany({
    where: ids, data: { estado: EstadoLiquidacion.PAGADA, fecha: new Date(), referencia: pago.referencia, falloEn: null, motivoFallo: null },
  });
  r.pagadas += filas.length;
  r.total = round2(r.total + monto);
  avisos.push({ filas, monto, referencia: pago.referencia });
}

async function pagar(ids?: number[]): Promise<Pagos> {
  const pendientes = await prisma.liquidacion.findMany({ where: { estado: EstadoLiquidacion.PENDIENTE, ...(ids && { id: { in: ids } }) }, include: incluir });
  const grupos = new Map<number, Fila[]>();
  for (const l of pendientes) {
    const grupo = grupos.get(l.transportistaId);
    if (grupo) grupo.push(l);
    else grupos.set(l.transportistaId, [l]);
  }
  const pagos: Pagos = { r: { pagadas: 0, total: 0, sinCuenta: [], fallidas: [] }, avisos: [] };
  for (const filas of grupos.values()) await pagarGrupo(filas, pagos);
  return pagos;
}

// Cola propia: dos pagos a la vez no transfieren dos veces, y no frena la de las consolidaciones.
const colaPagos = crearCola();

/** Paga las liquidaciones pendientes (todas, o solo `ids`). Sin cuenta bancaria quedan pendientes. Los correos salen fuera de la cola. */
export async function pagarLiquidaciones(ids?: number[]): Promise<ResultadoPago> {
  await liquidarCompletadas();
  const { r, avisos } = await colaPagos(() => pagar(ids));
  await Promise.all(avisos.map(avisar));
  if (r.pagadas + r.sinCuenta.length + r.fallidas.length > 0) registrarEvento("liquidaciones_pagadas", { pagadas: r.pagadas, total: r.total, sinCuenta: r.sinCuenta.length, fallidas: r.fallidas.length });
  return r;
}
