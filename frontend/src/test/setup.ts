import { afterEach, beforeEach, vi } from "vitest";
import { cleanup, configure } from "@testing-library/react";

// findBy/waitFor esperan 1 s por defecto: con la máquina cargada (Docker, otra suite en paralelo) no alcanza.
configure({ asyncUtilTimeout: 5000 });

// jsdom no trae Web Locks: una fila en memoria, como la del navegador en una sola pestaña.
let turno: Promise<unknown> = Promise.resolve();
const request = (_nombre: string, tarea: () => Promise<unknown>) => {
  const hecho = turno.then(tarea);
  turno = hecho.catch(() => undefined);
  return hecho;
};
Object.defineProperty(navigator, "locks", { value: { request } });

beforeEach(() => { turno = Promise.resolve(); }); // una petición colgada de la prueba anterior no bloquea la siguiente

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});
