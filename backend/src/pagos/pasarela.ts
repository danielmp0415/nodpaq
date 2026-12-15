import { randomUUID } from "node:crypto";

/** Interfaz de la pasarela de pago. Solo existe la simulada: conectar una real (p. ej. Azul) es implementar sus tres métodos. */
export type Cobro = { facturaId: number; monto: number; token: string; simularFallo: boolean };
export type ResultadoCobro = { aprobado: boolean; referencia: string };
/** Transferencia al transportista: una por transportista, con el neto de varias liquidaciones. */
export type Transferencia = { transportistaId: number; monto: number; cuenta: string };
export type DatosTarjeta = { numero: string; mes: number; anio: number; cvv: string; titular: string };
export interface PasarelaPago {
  cobrar(c: Cobro): Promise<ResultadoCobro>;
  /** Cambia los datos de la tarjeta por un token; el número completo y el CVV no se guardan nunca. */
  tokenizar(t: DatosTarjeta): Promise<string>;
  transferir(t: Transferencia): Promise<ResultadoCobro>;
}

/** Aprueba siempre, salvo que el cliente pulse «Simular fallo» en la pantalla de la pasarela. */
export const pasarelaSimulada: PasarelaPago = {
  cobrar: ({ facturaId, simularFallo }) =>
    Promise.resolve({ aprobado: !simularFallo, referencia: `SIM-${facturaId}-${Date.now()}` }),
  tokenizar: () => Promise.resolve(`tok_sim_${randomUUID()}`),
  // Para la demo: una cuenta que termina en 0000 se rechaza, así se puede ver una transferencia fallida.
  transferir: ({ transportistaId, cuenta }) =>
    Promise.resolve({ aprobado: !cuenta.endsWith("0000"), referencia: `SIM-TRF-${transportistaId}-${Date.now()}` }),
};

let forzada: PasarelaPago | null = null;

export const obtenerPasarela = (): PasarelaPago => forzada ?? pasarelaSimulada;

/** Solo para pruebas: null vuelve a la simulada. */
export function usarPasarela(p: PasarelaPago | null): void {
  forzada = p;
}
