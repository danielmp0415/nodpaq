import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { rangoDeMes } from "../../lib/meses.js";
import { EstadoPedido } from "../estados.js";

/** Una entrega es puntual si llegó como mucho 30 min después de su hora estimada. */
const TOLERANCIA_MS = 30 * 60_000;

type Quien = { id: number; nombre: string };
export type Entrega = { aTiempo: boolean; conductor: Quien; transportista: Quien };
/** `puntualidad`: fracción 0–1 de las entregas a tiempo; null sin entregas. */
export type Puntualidad = { entregas: number; puntualidad: number | null };

/** Entregas hechas en el mes. Frente a la última hora avisada al cliente: si la ruta salió tarde, la recalculada (RF-05.6).
 * Solo ENTREGADO: una entrega fallida también marca la hora real de su parada. */
export async function entregasDelMes(where: Prisma.PedidoWhereInput, mes: string): Promise<Entrega[]> {
  const quien = { id: true, nombre: true } as const;
  const filas = await prisma.paradaRuta.findMany({
    where: { tipo: "ENTREGA", horaEstimada: { not: null }, horaReal: rangoDeMes(mes), pedido: { AND: [where, { estado: EstadoPedido.ENTREGADO, rutaId: { not: null } }] } },
    select: { horaEstimada: true, horaReal: true, pedido: { select: { ruta: { select: { conductor: { select: { ...quien, transportista: { select: quien } } } } } } } },
  });
  return filas.map(({ horaEstimada, horaReal, pedido }) => {
    const { transportista, ...conductor } = pedido.ruta!.conductor;
    return { aTiempo: horaReal!.getTime() - horaEstimada!.getTime() <= TOLERANCIA_MS, conductor, transportista };
  });
}

export const resumirPuntualidad = (entregas: Entrega[]): Puntualidad => ({
  entregas: entregas.length,
  puntualidad: entregas.length === 0 ? null : Math.round((entregas.filter((e) => e.aTiempo).length / entregas.length) * 10_000) / 10_000,
});

/** Una fila por conductor o por transportista con entregas, en orden alfabético. */
export function puntualidadPor(entregas: Entrega[], clave: "conductor" | "transportista"): (Quien & Puntualidad)[] {
  const grupos = new Map<number, Entrega[]>();
  for (const e of entregas) grupos.set(e[clave].id, [...(grupos.get(e[clave].id) ?? []), e]);
  return [...grupos.values()].map((g) => ({ ...g[0][clave], ...resumirPuntualidad(g) })).sort((a, b) => a.nombre.localeCompare(b.nombre));
}
