import { cerrarRutasVencidas } from "./ruteo/cierre.service.js";
import { enviarNotificacionesPendientes } from "./notificaciones/notificaciones.service.js";
import { pagarLiquidaciones } from "./pagos/liquidaciones.service.js";

export type ResultadoJobs = { rutasCerradas: number; enviadas: number; fallidas: number; liquidacionesPagadas: number };

const LUNES = 1;

/** Cierra las rutas vencidas (cada cierre ya se serializa con las consolidaciones), avisa de las recogidas de mañana y, los lunes, paga las liquidaciones. */
export async function ejecutarJobs(ahora: Date = new Date()): Promise<ResultadoJobs> {
  const rutasCerradas = await cerrarRutasVencidas(ahora);
  const avisos = await enviarNotificacionesPendientes(ahora);
  // shortcut: corre cada minuto del lunes; solo encuentra las que falten (p. ej. sin cuenta). Con muchas, marcar el lunes ya pagado.
  const liquidacionesPagadas = ahora.getDay() === LUNES ? (await pagarLiquidaciones()).pagadas : 0;
  return { rutasCerradas, ...avisos, liquidacionesPagadas };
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
