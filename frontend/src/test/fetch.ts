import { vi } from "vitest";
import type { PerfilDTO, Rol } from "../api/tipos";

// `espera`: la respuesta llega cuando esa promesa se resuelve (simula un backend lento).
type Respuesta = { status?: number; cuerpo?: unknown; espera?: Promise<void>; sinRed?: boolean };

// Responde según la clave "METODO /ruta"; sin coincidencia, 404.
export function simularApi(rutas: Record<string, Respuesta>) {
  const mock = vi.fn((url: string, init?: RequestInit) => {
    const ruta = new URL(url).pathname;
    const r = rutas[`${init?.method ?? "GET"} ${ruta}`] ?? { status: 404, cuerpo: { error: "No encontrado" } };
    if (r.sinRed) return Promise.reject(new TypeError("Failed to fetch")); // como fetch sin conexión
    const status = r.status ?? 200;
    const cuerpo = status === 204 ? null : JSON.stringify(r.cuerpo ?? {});
    const respuesta = new Response(cuerpo, { status });
    return r.espera ? r.espera.then(() => respuesta) : Promise.resolve(respuesta);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

export function jwtFalso(rol: Rol): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "none" })}.${b64({ rol, id: 1 })}.`; // id 1 = el de perfilFalso
}

export function perfilFalso(rol: Rol, extra: Partial<PerfilDTO> = {}): PerfilDTO {
  return {
    id: 1, nombre: "Usuario de prueba", email: "prueba@ejemplo.com", telefono: null, rol,
    dosPasosActivo: false, organizacion: null, sucursal: null, conductor: null, ...extra,
  };
}

// Deja token y perfil listos para renderizar una página ya logueado.
export function conSesion(rol: Rol, extra: Partial<PerfilDTO> = {}) {
  localStorage.setItem("token", jwtFalso(rol));
  return simularApi({ "GET /perfil": { cuerpo: perfilFalso(rol, extra) } });
}

// Cuerpos enviados por POST a `ruta`, en orden: JSON, o un formulario (multipart) como objeto con sus campos.
export const cuerpos = (mock: ReturnType<typeof simularApi>, ruta: string) =>
  mock.mock.calls
    .filter(([url, init]) => url.endsWith(ruta) && init?.body != null) // un GET a la misma ruta no tiene cuerpo
    .map(([, init]) => (init?.body instanceof FormData ? Object.fromEntries(init.body) : (JSON.parse(init?.body as string) as Record<string, unknown>)));
