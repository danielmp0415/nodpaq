import type { Prisma } from "@prisma/client";
import { registrarError } from "../lib/registro.js";

/** Crédito fiscal: todos los clientes tienen RNC. shortcut: secuencia simulada; el e-CF real de la DGII queda fuera de alcance. */
const TIPO = "B01";

/** Toma el siguiente NCF dentro de la transacción de la factura: el UPDATE … RETURNING bloquea la fila, así dos
 * emisiones simultáneas nunca reciben el mismo número. Agotada o vencida: null (la factura sale sin NCF) y se registra. */
export async function siguienteNcf(tx: Prisma.TransactionClient, ahora: Date): Promise<string | null> {
  const filas = await tx.$queryRaw<{ numero: number }[]>`
    UPDATE secuencia_ncf SET siguiente = siguiente + 1
    WHERE tipo = ${TIPO} AND siguiente <= hasta AND vence >= ${ahora}::date
    RETURNING siguiente - 1 AS numero`;
  if (filas.length === 0) {
    registrarError(`Secuencia de NCF ${TIPO} agotada o vencida: la factura se emite sin NCF`);
    return null;
  }
  return `${TIPO}${String(filas[0].numero).padStart(8, "0")}`;
}
