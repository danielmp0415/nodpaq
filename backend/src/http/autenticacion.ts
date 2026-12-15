import type { RequestHandler } from "express";
import { motivoRechazo, sesionDeToken, type UsuarioSesion } from "../core/auth/sesion.js";
import { estadoSesion } from "../core/auth/usuarios.js";
import { EstadoUsuario } from "../core/estados.js";
import type { Rol } from "../core/auth/roles.js";
import { cuentaDe, registrarSeguridad } from "../lib/registro.js";
import { leerCookie } from "./cookies.js";
import { AppError } from "./errores.js";

// Sin token es solo un visitante; con un token que no vale queda «sesion_invalida» (vencida, inválida o revocada).
async function usuarioVigente(token: string | undefined): Promise<UsuarioSesion> {
  const usuario = token ? sesionDeToken(token) : null;
  if (!usuario) {
    if (token) registrarSeguridad("sesion_invalida", { motivo: motivoRechazo(token) });
    throw new AppError(401, "No autenticado");
  }
  // El token solo vale si el usuario sigue activo y no se revocaron sus sesiones.
  const vigente = await estadoSesion(usuario);
  if (!vigente || vigente.estado !== EstadoUsuario.ACTIVO || vigente.versionSesion !== usuario.version) {
    registrarSeguridad("sesion_invalida", { motivo: "revocada", cuenta: cuentaDe(usuario) });
    throw new AppError(401, "No autenticado");
  }
  return usuario;
}

export function requireAuth(...roles: Rol[]): RequestHandler {
  return async (req, _res, next) => {
    // La app usa la cookie; Postman y los tests, el Bearer. Si llegan los dos, manda el Bearer (aunque sea inválido).
    const { authorization } = req.headers;
    const token = authorization ? authorization.match(/^Bearer (.+)$/)?.[1] : leerCookie(req, "sesion");
    const usuario = await usuarioVigente(token);
    if (roles.length > 0 && !roles.includes(usuario.rol)) {
      registrarSeguridad("acceso_denegado", { cuenta: cuentaDe(usuario), rol: usuario.rol });
      throw new AppError(403, "No autorizado");
    }
    req.usuario = usuario;
    next();
  };
}
