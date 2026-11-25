import type { UsuarioSesion } from "../core/auth/sesion.js";

declare global {
  namespace Express {
    interface Request {
      usuario: UsuarioSesion;
    }
  }
}
