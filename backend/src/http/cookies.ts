import type { CookieOptions, Request, Response } from "express";
import { config } from "../config.js";
import { VIGENCIA_DISPOSITIVO_MS } from "../core/auth/dos-pasos.service.js";
import { VIGENCIA_SESION_MS } from "../core/auth/sesion.js";

// `sesion`: el JWT. `dispositivo`: el token de «Recordar este dispositivo».
type Cookie = "sesion" | "dispositivo";
const VIGENCIA_MS: Record<Cookie, number> = { sesion: VIGENCIA_SESION_MS, dispositivo: VIGENCIA_DISPOSITIVO_MS };

// Las cookies no separan puertos: con el puerto en el nombre, desarrollo (5173) y producción local (8080) no se pisan.
function nombreDe(cookie: Cookie): string {
  const { port } = new URL(config.frontendUrl);
  return port ? `${cookie}_${port}` : cookie;
}

// Secure solo con https: en http://localhost Safari descartaría la cookie.
const opciones = (): CookieOptions => ({ httpOnly: true, sameSite: "strict", path: "/", secure: config.frontendUrl.startsWith("https:") });

export const ponerCookie = (res: Response, cookie: Cookie, valor: string) =>
  res.cookie(nombreDe(cookie), valor, { ...opciones(), maxAge: VIGENCIA_MS[cookie] });

export const borrarCookie = (res: Response, cookie: Cookie) => res.clearCookie(nombreDe(cookie), opciones());

// Los dos valores (JWT y hexadecimal) no llevan caracteres que haya que decodificar.
export function leerCookie(req: Request, cookie: Cookie): string | undefined {
  const inicio = `${nombreDe(cookie)}=`;
  return req.headers.cookie?.split("; ").find((c) => c.startsWith(inicio))?.slice(inicio.length);
}
