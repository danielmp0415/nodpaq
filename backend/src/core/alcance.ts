import type { Prisma } from "@prisma/client";
import { AppError } from "../http/errores.js";
import type { UsuarioSesion } from "./auth/sesion.js";

const noAutorizado = () => new AppError(403, "No autorizado");

// Única fuente de filtros por rol.
export function filtroPedidos(u: UsuarioSesion): Prisma.PedidoWhereInput {
  switch (u.rol) {
    case "ADMIN_PLATAFORMA":
      return {};
    case "ADMIN_CLIENTE":
      return { creadoPor: { empresaId: u.clienteId ?? -1 } };
    case "CLIENTE":
      return { creadoPor: { sucursalId: u.sucursalId ?? -1 } };
    default:
      throw noAutorizado();
  }
}

export function rutasVisibles(u: UsuarioSesion): Prisma.RutaWhereInput {
  switch (u.rol) {
    case "ADMIN_PLATAFORMA":
      return {};
    case "ADMIN_TRANSPORTISTA":
      return { camion: { transportistaId: u.transportistaId ?? -1 } };
    case "CONDUCTOR":
      return { conductorId: u.conductorId ?? -1 };
    default:
      throw noAutorizado();
  }
}
