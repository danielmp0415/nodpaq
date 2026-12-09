const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export class ErrorApi extends Error {
  constructor(
    public status: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
  }
}

// `blob`: la respuesta es un archivo (p. ej. la foto de entrega), no JSON.
type Opciones = { metodo?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; cuerpo?: unknown; ignorar401?: boolean; blob?: boolean };

function cabeceras(conJson: boolean): Headers {
  const h = new Headers();
  const token = localStorage.getItem("token");
  if (token) h.set("Authorization", `Bearer ${token}`);
  if (conJson) h.set("Content-Type", "application/json");
  return h;
}

// FormData (multipart, p. ej. con la foto de entrega) va tal cual: el navegador pone el Content-Type con su separador.
const cuerpoDe = (cuerpo: unknown) => (cuerpo === undefined ? null : cuerpo instanceof FormData ? cuerpo : JSON.stringify(cuerpo));

async function lanzarError(res: Response, ignorar401: boolean): Promise<never> {
  // Aunque el token ya no exista (p. ej. lo borró el usuario) un 401 sigue siendo sesión expirada.
  if (res.status === 401 && !ignorar401) {
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("sesion-expirada"));
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; detalles?: unknown };
  throw new ErrorApi(res.status, json.error ?? `Error ${res.status}`, json.detalles);
}

// Un POST/PATCH que vence pudo haberse guardado igual: no se invita a reintentar a ciegas.
const mensajeTiempo = (metodo: string) =>
  metodo === "GET" ? "El servidor tardó demasiado en responder" : "El servidor tardó demasiado en responder. Puede que se haya guardado: revisa antes de reintentar.";

export async function api<T>(ruta: string, { metodo = "GET", cuerpo, ignorar401 = false, blob = false }: Opciones = {}): Promise<T> {
  const res = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: cabeceras(typeof cuerpoDe(cuerpo) === "string"),
    body: cuerpoDe(cuerpo),
    signal: AbortSignal.timeout(60_000),
  }).catch((e: unknown) => {
    if (e instanceof DOMException && e.name === "TimeoutError") throw new ErrorApi(0, mensajeTiempo(metodo));
    throw new ErrorApi(0, "No se pudo conectar con el servidor");
  });
  if (!res.ok) return lanzarError(res, ignorar401);
  if (res.status === 204) return undefined as T;
  return (blob ? await res.blob() : await res.json()) as T;
}

export const mensajeDeError = (e: unknown) => (e instanceof Error ? e.message : "Ocurrió un error inesperado");

/** null cuando la API responde `status` (p. ej. 404 "no existe" o 409 "aún no"); los demás errores siguen. */
export const nuloSi = <T>(status: number, promesa: Promise<T>): Promise<T | null> =>
  promesa.catch((e: unknown) => {
    if (e instanceof ErrorApi && e.status === status) return null;
    throw e;
  });
