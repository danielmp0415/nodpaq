import jwt, { type JwtPayload } from "jsonwebtoken";
import { config } from "../../config.js";
import type { Rol } from "./roles.js";

export type UsuarioSesion = {
  id: number;
  tabla: "cliente" | "transportista" | "admin";
  rol: Rol;
  version: number;
  clienteId: number | null;
  sucursalId: number | null;
  transportistaId: number | null;
  conductorId: number | null;
};

export const VIGENCIA_SESION_MS = 8 * 60 * 60_000; // la del JWT y la de su cookie

export function firmarToken(u: UsuarioSesion): string {
  return jwt.sign({ ...u }, config.jwtSecret, { expiresIn: VIGENCIA_SESION_MS / 1000 });
}

const TABLAS = ["cliente", "transportista", "admin"];
const ROLES = ["ADMIN_PLATAFORMA", "ADMIN_CLIENTE", "CLIENTE", "ADMIN_TRANSPORTISTA", "CONDUCTOR"];
const esEntero = (v: unknown): v is number => Number.isInteger(v);
const esEnteroONulo = (v: unknown) => v === null || esEntero(v);

// Valida la forma del payload; devuelve la sesión o null.
function sesionValida(p: JwtPayload): UsuarioSesion | null {
  const ok =
    esEntero(p.id) && esEntero(p.version) && TABLAS.includes(p.tabla as string) && ROLES.includes(p.rol as string) &&
    [p.clienteId, p.sucursalId, p.transportistaId, p.conductorId].every(esEnteroONulo);
  return ok ? (p as unknown as UsuarioSesion) : null;
}

// Devuelve la sesión del token, o null si es inválido o es un desafío 2FA (lleva `proposito`).
export function sesionDeToken(token: string, { ignoreExpiration = false } = {}): UsuarioSesion | null {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], ignoreExpiration });
    return typeof p === "string" || "proposito" in p ? null : sesionValida(p);
  } catch {
    return null;
  }
}

/** Por qué no vale un token que `sesionDeToken` rechazó: vencido es lo normal; mal firmado o mal formado, sospechoso. */
export const motivoRechazo = (token: string): "vencida" | "invalida" =>
  sesionDeToken(token, { ignoreExpiration: true }) ? "vencida" : "invalida";

const VIGENCIA_DESAFIO = "10m";

export function firmarDesafio({ id, tabla }: Pick<UsuarioSesion, "id" | "tabla">): string {
  return jwt.sign({ sub: String(id), tabla, proposito: "2fa" }, config.jwtSecret, { expiresIn: VIGENCIA_DESAFIO });
}

// Referencia al usuario de un desafío 2FA válido, o null.
export function refDeDesafio(token: string): Pick<UsuarioSesion, "id" | "tabla"> | null {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof p === "string" || p.proposito !== "2fa" || !["cliente", "transportista", "admin"].includes(p.tabla as string)) return null;
    return { id: Number(p.sub), tabla: p.tabla as UsuarioSesion["tabla"] };
  } catch {
    return null;
  }
}
