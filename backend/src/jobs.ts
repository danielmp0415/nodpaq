import { avisarRutasAtrasadas } from "./ruteo/atrasos.service.js";
import { cerrarRutasVencidas } from "./ruteo/cierre.service.js";
import { enviarNotificacionesPendientes } from "./notificaciones/notificaciones.service.js";
import { limpiarErroresNavegador } from "./http/erroresNavegador.js";
import { limpiarLimites } from "./http/limite.js";
import { limpiarActividad } from "./core/auth/actividad.js";
import { pagarLiquidaciones } from "./pagos/liquidaciones.service.js";
import { registrarError, registrarInfo } from "./lib/registro.js";

export type ResultadoJobs = { rutasCerradas: number; rutasAtrasadas: number; enviadas: number; fallidas: number; liquidacionesPagadas: number };

const LUNES = 1;
const HORA_PAGO = 8;
const esHoraDePagar = (d: Date) => d.getDay() === LUNES && d.getHours() === HORA_PAGO;
let primeraVez = true; // al arrancar también se escribe la línea, o Grafana diría «Sin señal» hasta la hora en punto
let ultimoPago = ""; // una vez por lunes; lo que falle o quede sin cuenta lo paga la plataforma a mano

/** Cierra las rutas vencidas (cada cierre ya se serializa con las consolidaciones), avisa de las recogidas de mañana y los lunes a las 8:00 paga las liquidaciones. */
export async function ejecutarJobs(ahora: Date = new Date()): Promise<ResultadoJobs> {
  const rutasCerradas = await cerrarRutasVencidas(ahora);
  const rutasAtrasadas = await avisarRutasAtrasadas(ahora);
  const avisos = await enviarNotificacionesPendientes(ahora);
  await limpiarLimites(ahora);
  await limpiarErroresNavegador(ahora);
  await limpiarActividad(ahora);
  const toca = esHoraDePagar(ahora) && ultimoPago !== ahora.toDateString();
  if (toca) ultimoPago = ahora.toDateString();
  const liquidacionesPagadas = toca ? (await pagarLiquidaciones()).pagadas : 0;
  const r = { rutasCerradas, rutasAtrasadas, ...avisos, liquidacionesPagadas };
  // Cuando hizo algo, y en el minuto :00 aunque no, para ver en Grafana que sigue corriendo; una línea por minuto taparía el resto.
  if (primeraVez || ahora.getMinutes() === 0 || Object.values(r).some((n) => n > 0)) registrarInfo("Jobs", r);
  primeraVez = false;
  return r;
}

export function iniciarJobs(intervaloMs = 60_000): NodeJS.Timeout {
  let corriendo = false;
  return setInterval(() => {
    if (corriendo) return;
    corriendo = true;
    ejecutarJobs()
      .catch((error: unknown) => registrarError("Falló la ejecución de los jobs:", error))
      .finally(() => {
        corriendo = false;
      });
  }, intervaloMs);
}
