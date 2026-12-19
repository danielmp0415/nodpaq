import { fechaLocal, parsearFecha } from "../../lib/fechas.js";

// RF-05.9: vencimiento de la licencia del conductor y del seguro del camión. El día del vencimiento todavía vale.
const DIAS_AVISO = 30;

export type EstadoDocumento = "SIN_FECHA" | "VENCIDO" | "POR_VENCER" | "VIGENTE";

/** Filtro de una columna @db.Date: ya vencida el día local de `dia` (sin fecha no cuenta como vencida). */
export const vencidoEl = (dia: Date) => ({ lt: parsearFecha(fechaLocal(dia)) });

export function estadoDocumento(vence: Date | null, hoy = new Date()): EstadoDocumento {
  if (!vence) return "SIN_FECHA";
  if (vence < parsearFecha(fechaLocal(hoy))) return "VENCIDO";
  const limite = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + DIAS_AVISO);
  return vence <= parsearFecha(fechaLocal(limite)) ? "POR_VENCER" : "VIGENTE";
}

export type ResumenDocumentos = { vencidos: number; porVencer: number; sinFecha: number };

/** Cuántos hay que atender, para el panel. */
export function resumirDocumentos(fechas: (Date | null)[], hoy: Date): ResumenDocumentos {
  const estados = fechas.map((f) => estadoDocumento(f, hoy));
  const contar = (e: EstadoDocumento) => estados.filter((x) => x === e).length;
  return { vencidos: contar("VENCIDO"), porVencer: contar("POR_VENCER"), sinFecha: contar("SIN_FECHA") };
}
