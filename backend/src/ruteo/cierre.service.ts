import type { Prisma, Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { EstadoFactura, EstadoRuta } from "../core/estados.js";
import { marcarProgramados, resumenesDePedidos } from "../core/pedidos/pedidos.consultas.js";
import { corteDe, fechaLocal, parsearFecha } from "../lib/fechas.js";
import { serializar } from "../lib/serializar.js";
import { cargarRuta, horarioDe, medir } from "./consolidacion.service.js";
import type { Parada } from "./insercion.js";
import { round2 } from "./pricing.js";
import { registrarError } from "../lib/registro.js";

type Cierre = { ruta: Ruta; secuencia: Parada[]; horas: Date[]; llegada: Date; precios: Map<number, number>; ahora: Date };

export function datosFactura(pedidoId: number, subtotal: number, ahora: Date) {
  const itbis = round2(subtotal * config.itbis);
  return { pedidoId, subtotal, itbis, total: round2(subtotal + itbis), estado: EstadoFactura.EMITIDA, emitidaEn: ahora };
}

/** Todo o nada; el `updateMany` con estado ABIERTA evita que dos cierres simultáneos emitan facturas dos veces. */
async function guardarCierre(tx: Prisma.TransactionClient, c: Cierre): Promise<boolean> {
  const { count } = await tx.ruta.updateMany({
    where: { id: c.ruta.id, estado: EstadoRuta.ABIERTA },
    data: { estado: EstadoRuta.PROGRAMADA, fechaSalida: c.horas[0], llegadaEstimada: c.llegada },
  });
  if (count !== 1) return false;
  for (const [i, p] of c.secuencia.entries()) {
    await tx.paradaRuta.update({ where: { pedidoId_tipo: { pedidoId: p.pedidoId, tipo: p.tipo } }, data: { horaEstimada: c.horas[i] } });
  }
  const ids = [...c.precios.keys()];
  await tx.factura.createMany({ data: ids.map((id) => datosFactura(id, c.precios.get(id)!, c.ahora)) });
  await marcarProgramados(tx, ids);
  return true;
}

/** Cierra la ruta (RF-04.3, RF-05.1–05.4): horas de parada, llegada final, facturas y pedidos PROGRAMADO.
 * Devuelve si la cerró: no hace nada si no está ABIERTA o no tiene pedidos. */
export async function cerrarRuta(rutaId: number, ahora: Date): Promise<boolean> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId } });
  if (ruta?.estado !== EstadoRuta.ABIERTA) return false;
  const { secuencia, pedidos } = await cargarRuta(ruta);
  if (pedidos.length === 0) return false;
  const [dist, resumenes] = await Promise.all([medir(pedidos), resumenesDePedidos(pedidos.map((p) => p.id))]);
  const { horas, llegada } = horarioDe({ secuencia, pedidos, minutos: dist.minutos });
  const precios = new Map([...resumenes].map(([id, r]) => [id, r.precioCotizado]));
  return prisma.$transaction((tx) => guardarCierre(tx, { ruta, secuencia, horas, llegada, precios, ahora }));
}

/** Cierra las rutas ABIERTA cuyo corte ya pasó. Pasa por la cola para no cruzarse con un pedido que se está consolidando. */
export async function cerrarRutasVencidas(ahora: Date): Promise<number> {
  const abiertas = await prisma.ruta.findMany({ where: { estado: EstadoRuta.ABIERTA }, orderBy: { id: "asc" } });
  const vencidas = abiertas.filter((r) => corteDe(parsearFecha(fechaLocal(r.fechaSalida))) <= ahora);
  let cerradas = 0;
  for (const r of vencidas) {
    try {
      if (await serializar(() => cerrarRuta(r.id, ahora))) cerradas++;
    } catch (e) {
      registrarError(`No se pudo cerrar la ruta ${r.id}:`, e);
    }
  }
  return cerradas;
}
