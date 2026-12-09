import type { Almacen, Aviso, Pendiente } from "../lib/colaOffline";

/** Almacén de la cola en memoria (jsdom no trae IndexedDB). */
export function almacenEnMemoria(): Almacen & { vaciar(): void } {
  let datos = { pendientes: [] as Pendiente[], avisos: [] as Aviso[] };
  return {
    leer: () => Promise.resolve(structuredClone(datos)),
    guardar: (d) => { datos = structuredClone(d); return Promise.resolve(); },
    vaciar: () => { datos = { pendientes: [], avisos: [] }; },
  };
}

/** Para `vi.mock("…/lib/colaOffline", colaEnMemoria)`: la cola real con almacén en memoria. */
export const almacenCompartido = almacenEnMemoria();
export async function colaEnMemoria(importar: () => Promise<typeof import("../lib/colaOffline")>) {
  const real = await importar();
  return { ...real, cola: real.crearCola(almacenCompartido) };
}
