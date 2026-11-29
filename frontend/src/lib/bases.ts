import { useSesion } from "../sesion/sesion";

const BASE_RUTAS: Partial<Record<string, string>> = { ADMIN_PLATAFORMA: "/plataforma/rutas", CONDUCTOR: "/conductor/rutas" };

/** Las páginas de pedidos y rutas se comparten entre roles; solo cambia la ruta base. */
export function useBases() {
  const rol = useSesion().usuario?.rol ?? "";
  const plataforma = rol === "ADMIN_PLATAFORMA";
  return {
    plataforma,
    pedidos: plataforma ? "/plataforma/pedidos" : "/empresa/pedidos",
    rutas: BASE_RUTAS[rol] ?? "/transportista/rutas",
  };
}
