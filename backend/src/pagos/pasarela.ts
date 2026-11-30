import { randomUUID } from "node:crypto";

/** Interfaz de la pasarela de pago. Solo existe la simulada: conectar una real (p. ej. Azul) es implementar `cobrar` y `tokenizar`. */
export type Cobro = { facturaId: number; monto: number; token: string; simularFallo: boolean };
export type ResultadoCobro = { aprobado: boolean; referencia: string };
export type DatosTarjeta = { numero: string; mes: number; anio: number; cvv: string; titular: string };
export interface PasarelaPago {
  cobrar(c: Cobro): Promise<ResultadoCobro>;
  /** Cambia los datos de la tarjeta por un token; el número completo y el CVV no se guardan nunca. */
  tokenizar(t: DatosTarjeta): Promise<string>;
}

/** Aprueba siempre, salvo que el cliente pulse «Simular fallo» en la pantalla de la pasarela. */
export const pasarelaSimulada: PasarelaPago = {
  cobrar: ({ facturaId, simularFallo }) =>
    Promise.resolve({ aprobado: !simularFallo, referencia: `SIM-${facturaId}-${Date.now()}` }),
  tokenizar: () => Promise.resolve(`tok_sim_${randomUUID()}`),
};

let forzada: PasarelaPago | null = null;

export const obtenerPasarela = (): PasarelaPago => forzada ?? pasarelaSimulada;

/** Solo para pruebas: null vuelve a la simulada. */
export function usarPasarela(p: PasarelaPago | null): void {
  forzada = p;
}
