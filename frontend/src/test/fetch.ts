import { vi } from "vitest";
import type { PerfilDTO, Rol } from "../api/tipos";

type Respuesta = { status?: number; cuerpo?: unknown };

// Responde según la clave "METODO /ruta"; sin coincidencia, 404.
export function simularApi(rutas: Record<string, Respuesta>) {
  const mock = vi.fn((url: string, init?: RequestInit) => {
    const ruta = new URL(url).pathname;
    const r = rutas[`${init?.method ?? "GET"} ${ruta}`] ?? { status: 404, cuerpo: { error: "No encontrado" } };
    const status = r.status ?? 200;
    const cuerpo = status === 204 ? null : JSON.stringify(r.cuerpo ?? {});
    return Promise.resolve(new Response(cuerpo, { status }));
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

export function jwtFalso(rol: Rol): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "none" })}.${b64({ rol })}.`;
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

// Cuerpos JSON enviados por POST a `ruta`, en orden.
export const cuerpos = (mock: ReturnType<typeof simularApi>, ruta: string) =>
  mock.mock.calls
    .filter(([url]) => url.endsWith(ruta))
    .map(([, init]) => JSON.parse(init?.body as string) as Record<string, unknown>);
