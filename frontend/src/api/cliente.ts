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

type Opciones = { metodo?: "GET" | "POST" | "PATCH"; cuerpo?: unknown; ignorar401?: boolean };

function cabeceras(conCuerpo: boolean): Headers {
  const h = new Headers();
  const token = localStorage.getItem("token");
  if (token) h.set("Authorization", `Bearer ${token}`);
  if (conCuerpo) h.set("Content-Type", "application/json");
  return h;
}

async function lanzarError(res: Response, ignorar401: boolean): Promise<never> {
  if (res.status === 401 && !ignorar401 && localStorage.getItem("token")) {
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("sesion-expirada"));
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; detalles?: unknown };
  throw new ErrorApi(res.status, json.error ?? `Error ${res.status}`, json.detalles);
}

export async function api<T>(ruta: string, { metodo = "GET", cuerpo, ignorar401 = false }: Opciones = {}): Promise<T> {
  const res = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: cabeceras(cuerpo !== undefined),
    body: cuerpo === undefined ? null : JSON.stringify(cuerpo),
  }).catch(() => {
    throw new ErrorApi(0, "No se pudo conectar con el servidor");
  });
  if (!res.ok) return lanzarError(res, ignorar401);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const mensajeDeError = (e: unknown) => (e instanceof Error ? e.message : "Ocurrió un error inesperado");
