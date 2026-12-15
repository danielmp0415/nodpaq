import { useEffect, useState } from "react";
import type { PosicionCamion } from "../api/seguimiento";
import { INTERVALO_UBICACION_MS } from "./useCompartirUbicacion";

/**
 * Consulta la última ubicación del camión cada 10 s mientras `activa`; con la pestaña oculta deja de consultar.
 * `cargar` debe ser estable (useCallback). Un fallo deja la última conocida: su hora dice qué tan vieja es.
 */
export function usePosicionCamion(cargar: () => Promise<PosicionCamion | null>, activa: boolean): PosicionCamion | null {
  const [posicion, setPosicion] = useState<PosicionCamion | null>(null);
  useEffect(() => {
    if (!activa) return;
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const consultar = () => void cargar().then(setPosicion, () => undefined);
    const alCambiarVisibilidad = () => {
      clearInterval(intervalo);
      if (document.visibilityState !== "visible") return;
      consultar();
      intervalo = setInterval(consultar, INTERVALO_UBICACION_MS);
    };
    alCambiarVisibilidad();
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [cargar, activa]);
  return activa ? posicion : null;
}
