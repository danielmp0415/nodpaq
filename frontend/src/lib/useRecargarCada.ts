import { useEffect } from "react";

/** Llama a `recargar` cada `ms` mientras la pestaña está visible, y al volver a ella. `recargar` debe ser estable. */
export function useRecargarCada(recargar: () => void, ms: number): void {
  useEffect(() => {
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const alCambiarVisibilidad = () => {
      clearInterval(intervalo);
      if (document.visibilityState !== "visible") return;
      intervalo = setInterval(recargar, ms);
    };
    const alVolver = () => {
      if (document.visibilityState === "visible") recargar();
      alCambiarVisibilidad();
    };
    alCambiarVisibilidad();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [recargar, ms]);
}
