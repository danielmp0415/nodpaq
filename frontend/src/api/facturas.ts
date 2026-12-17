import { api } from "./cliente";

export type FacturaListada = {
  id: number; numero: string; ncf: string | null; pedidoId: number; sucursal: string | null; total: number;
  estado: "EMITIDA" | "PENDIENTE_PAGO" | "PAGADA"; emitidaEn: string;
};
export type Facturas = { facturas: FacturaListada[]; resumen: { pendiente: number; pagadoMes: number } };

/** Las del alcance del usuario: el administrador las de la empresa, el usuario de sucursal las de su sucursal. */
export const listarFacturas = () => api<Facturas>("/facturas");
