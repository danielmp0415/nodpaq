import { api } from "./cliente";

// La app no puede borrar la cookie HttpOnly: se lo pide al backend. Sin conexión queda esta marca y se reintenta.
const PENDIENTE = "cierre-pendiente";

// Cierres e inicios de sesión van en fila, también entre pestañas: los dos cambian la misma cookie.
const enFila = async <T>(tarea: () => Promise<T>): Promise<T> => await navigator.locks.request("sesion", tarea);

/** Completa el cierre pendiente, si lo hay. Nunca falla: si el servidor no responde, sigue pendiente. */
export const completarCierre = (): Promise<void> =>
  enFila(async () => {
    if (localStorage.getItem(PENDIENTE) === null) return;
    await api<void>("/auth/logout", { metodo: "POST", ignorar401: true }).then(() => localStorage.removeItem(PENDIENTE), () => undefined);
  });

export function cerrarEnServidor(): Promise<void> {
  localStorage.setItem(PENDIENTE, "1");
  return completarCierre();
}

/** Login o registro. Completa antes el cierre pendiente y, si se abre una sesión nueva, lo descarta para que no la borre. */
export async function abrirSesion<T extends object>(entrar: () => Promise<T>): Promise<T> {
  await completarCierre();
  return enFila(async () => {
    const r = await entrar();
    if ("rol" in r) localStorage.removeItem(PENDIENTE);
    return r;
  });
}
