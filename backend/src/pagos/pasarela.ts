/** Interfaz de la pasarela de pago. Solo existe la simulada: conectar una real (p. ej. Azul) es implementar `cobrar`. */
export type Cobro = { facturaId: number; monto: number; simularFallo: boolean };
export type ResultadoCobro = { aprobado: boolean; referencia: string };
export interface PasarelaPago {
  cobrar(c: Cobro): Promise<ResultadoCobro>;
}

/** Aprueba siempre, salvo que el cliente pulse «Simular fallo» en la pantalla de la pasarela. */
export const pasarelaSimulada: PasarelaPago = {
  cobrar: ({ facturaId, simularFallo }) =>
    Promise.resolve({ aprobado: !simularFallo, referencia: `SIM-${facturaId}-${Date.now()}` }),
};

let forzada: PasarelaPago | null = null;

export const obtenerPasarela = (): PasarelaPago => forzada ?? pasarelaSimulada;

/** Solo para pruebas: null vuelve a la simulada. */
export function usarPasarela(p: PasarelaPago | null): void {
  forzada = p;
}
