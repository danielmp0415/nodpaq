import { useSesion } from "../sesion/sesion";

/** Las páginas de pedidos y rutas se comparten con la plataforma; solo cambia la ruta base. */
export function useBases() {
  const plataforma = useSesion().usuario?.rol === "ADMIN_PLATAFORMA";
  return {
    plataforma,
    pedidos: plataforma ? "/plataforma/pedidos" : "/empresa/pedidos",
    rutas: plataforma ? "/plataforma/rutas" : "/transportista/rutas",
  };
}
