import { cerrarRutasVencidas } from "./ruteo/cierre.service.js";
import { enviarNotificacionesPendientes } from "./notificaciones/notificaciones.service.js";

export type ResultadoJobs = { rutasCerradas: number; enviadas: number; fallidas: number };

/** Primero cierra las rutas vencidas (cada cierre ya se serializa con las consolidaciones) y después avisa de las recogidas de mañana. */
export async function ejecutarJobs(ahora: Date = new Date()): Promise<ResultadoJobs> {
  const rutasCerradas = await cerrarRutasVencidas(ahora);
  return { rutasCerradas, ...(await enviarNotificacionesPendientes(ahora)) };
}

export function iniciarJobs(intervaloMs = 60_000): NodeJS.Timeout {
  let corriendo = false;
  return setInterval(() => {
    if (corriendo) return;
    corriendo = true;
    ejecutarJobs()
      .catch((error: unknown) => console.error("Falló la ejecución de los jobs:", error))
      .finally(() => {
        corriendo = false;
      });
  }, intervaloMs);
}
