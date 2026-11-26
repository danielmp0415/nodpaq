import { Navigate, Outlet } from "react-router";
import type { Rol } from "../api/tipos";
import { panelDeRol, useSesion } from "../sesion/sesion";

export function RutaProtegida({ roles }: { roles: Rol[] }) {
  const { usuario } = useSesion();
  if (!usuario) return <Navigate to="/login" replace />;
  if (!roles.includes(usuario.rol)) return <Navigate to={panelDeRol(usuario.rol)} replace />;
  return <Outlet />;
}
