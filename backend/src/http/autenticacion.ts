import type { RequestHandler } from "express";
import { sesionDeToken } from "../core/auth/sesion.js";
import type { Rol } from "../core/auth/roles.js";
import { AppError } from "./errores.js";

export function requireAuth(...roles: Rol[]): RequestHandler {
  return (req, _res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const usuario = token ? sesionDeToken(token) : null;
    if (!usuario) throw new AppError(401, "No autenticado");
    if (roles.length > 0 && !roles.includes(usuario.rol)) throw new AppError(403, "No autorizado");
    req.usuario = usuario;
    next();
  };
}
