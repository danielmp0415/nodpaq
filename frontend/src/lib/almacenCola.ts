import type { Almacen } from "./colaOffline";

// IndexedDB y no localStorage: las fotos (~1 MB en base64) no caben en los ~5 MB de localStorage.
const BASE = "carga-compartida";
const STORE = "cola";
const CLAVE = "datos";

const promesa = <T>(r: IDBRequest<T>) => new Promise<T>((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error ?? new Error("IndexedDB")); });

function abrir(): Promise<IDBDatabase> {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  return promesa(r);
}

async function store(modo: IDBTransactionMode) {
  return (await abrir()).transaction(STORE, modo).objectStore(STORE);
}

// shortcut: sin test en jsdom (no trae IndexedDB y fake-indexeddb sería dependencia nueva); se prueba en el e2e.
export const almacenIndexedDB: Almacen = {
  async leer() {
    const d = (await promesa((await store("readonly")).get(CLAVE))) as Awaited<ReturnType<Almacen["leer"]>> | undefined;
    return d ?? { pendientes: [], avisos: [] };
  },
  async guardar(d) {
    await promesa((await store("readwrite")).put(d, CLAVE));
  },
};
