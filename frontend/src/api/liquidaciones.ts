import { api } from "./cliente";

// Copiado de backend/src/pagos/liquidaciones.service.ts.
export type EstadoLiquidacion = "PENDIENTE" | "PAGADA";
export type LiquidacionDTO = {
  id: number; rutaId: number; fechaRuta: string; placa: string;
  transportista: { id: number; nombre: string; tieneCuenta: boolean };
  bruto: number; comision: number; neto: number;
  estado: EstadoLiquidacion; fecha: string | null; referencia: string | null;
  /** Último intento de transferencia que falló; null si no falló o ya se pagó. */
  fallo: { fecha: string; motivo: string } | null;
};
export type ResultadoPago = { pagadas: number; total: number; sinCuenta: string[]; fallidas: string[] };

export const listarLiquidaciones = (estado?: EstadoLiquidacion) =>
  api<LiquidacionDTO[]>(`/liquidaciones${estado ? `?estado=${estado}` : ""}`);

/** Sin `ids` paga todas las pendientes. */
export const pagarLiquidaciones = (ids?: number[]) =>
  api<ResultadoPago>("/liquidaciones/pagar", { metodo: "POST", cuerpo: ids ? { ids } : {} });

export const sumaNeto = (ls: LiquidacionDTO[]) => Math.round(ls.reduce((s, l) => s + l.neto, 0) * 100) / 100;
