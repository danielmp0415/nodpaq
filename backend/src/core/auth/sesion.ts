import jwt from "jsonwebtoken";
import { config } from "../../config.js";
import type { Rol } from "./roles.js";

export type UsuarioSesion = {
  id: number;
  tabla: "cliente" | "transportista" | "admin";
  rol: Rol;
  clienteId: number | null;
  sucursalId: number | null;
  transportistaId: number | null;
  conductorId: number | null;
};

export function firmarToken(u: UsuarioSesion): string {
  return jwt.sign({ ...u }, config.jwtSecret, { expiresIn: "8h" });
}

// Devuelve la sesión del token, o null si es inválido o es un desafío 2FA (lleva `proposito`).
export function sesionDeToken(token: string): UsuarioSesion | null {
  try {
    const p = jwt.verify(token, config.jwtSecret);
    if (typeof p === "string" || "proposito" in p) return null;
    return p as unknown as UsuarioSesion;
  } catch {
    return null;
  }
}
