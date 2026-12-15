import { api, ErrorApi } from "../api/cliente";

export type TipoError = "render" | "error" | "promesa";

// Por carga de página: un error que se repite en un bucle no manda cien reportes (el backend además pone tope por IP).
const MAX_POR_CARGA = 5;
const enviados = new Set<string>();
export const olvidarReportes = () => enviados.clear();

// No son fallos de la app: los del servidor ya quedan en su log, la red caída no es un error del código, y las extensiones
// del navegador y el aviso de ResizeObserver son ruido conocido.
function esRuido(e: unknown): boolean {
  if (e instanceof ErrorApi) return true;
  if (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError")) return true;
  const texto = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
  return /-extension:\/\/|ResizeObserver loop|^Script error\.?$/.test(texto);
}

const mensajeDe = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 500) || "Error sin mensaje";
// Las primeras líneas bastan para ubicar el fallo; el resto es de React y del navegador.
const stackDe = (e: unknown) => (e instanceof Error && e.stack ? e.stack.split("\n").slice(0, 12).join("\n").slice(0, 4000) : undefined);

/** Manda al backend un error que la app no pudo manejar. Solo el mensaje, el stack y la ruta (sin «?» ni «#»): nada del estado ni de formularios. */
export function reportarError(tipo: TipoError, error: unknown): void {
  const mensaje = mensajeDe(error);
  if (esRuido(error) || enviados.has(mensaje) || enviados.size >= MAX_POR_CARGA) return;
  enviados.add(mensaje);
  const stack = stackDe(error);
  const cuerpo = { tipo, mensaje, ...(stack && { stack }), ruta: window.location.pathname.slice(0, 200) };
  // Si el reporte también falla no hay a quién avisar: se pierde sin romper nada más.
  api("/errores-cliente", { metodo: "POST", cuerpo, ignorar401: true }).catch(() => undefined);
}

/** Lo que se escapa de todo: errores de JavaScript sin capturar y promesas rechazadas sin manejar. */
export function vigilarErrores(ventana: Window = window): void {
  ventana.addEventListener("error", (e) => reportarError("error", e.error ?? e.message));
  ventana.addEventListener("unhandledrejection", (e) => reportarError("promesa", e.reason));
}
