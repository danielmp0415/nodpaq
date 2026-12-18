import { config } from "../config.js";
import { aHoraLocal } from "../lib/fechas.js";
import type { FnDistancia, Parada } from "./insercion.js";

export type Ventana = { inicio: Date; fin: Date };
/** `entrega` null: sin restricción más allá del fin de la jornada. */
export type Ventanas = { recogida: Ventana; entrega: Ventana | null };
export type Horario = { horas: Date[]; llegada: Date; factible: boolean };
/** `fin` ausente = sin límite (reasignación en curso: la ruta ya salió y no se puede descartar). */
type Entrada = { minutos: FnDistancia; salida: Date; ventanas?: Map<number, Ventanas>; fin?: Date };

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Desde cuándo se puede hacer la parada (0 = sin espera) y hasta cuándo (Infinity = sin límite). */
function limites(p: Parada, e: Entrada): { desde: number; hasta: number } {
  const v = e.ventanas?.get(p.pedidoId);
  const w = p.tipo === "RECOGIDA" ? v?.recogida : p.tipo === "ENTREGA" ? v?.entrega : null;
  return w ? { desde: w.inicio.getTime(), hasta: w.fin.getTime() } : { desde: 0, hasta: Infinity };
}

/** RF-05.4 con ventanas: cada parada suma el viaje desde la anterior más MINUTOS_POR_PARADA y se llega tras la última.
 * Si el camión llega antes del inicio de la ventana de la parada (recogida o entrega), espera; no es factible si llega
 * después de su fin o si termina después de `fin`. */
export function simularHorario(sec: Parada[], e: Entrada): Horario {
  const parada = config.ruteo.minutosPorParada * MINUTO;
  let t = e.salida.getTime();
  let factible = true;
  const horas = sec.map((p, i) => {
    if (i > 0) t += e.minutos(sec[i - 1], p) * MINUTO + parada;
    const { desde, hasta } = limites(p, e);
    t = Math.max(t, desde);
    if (t > hasta) factible = false;
    return new Date(t);
  });
  const llegada = new Date(t + parada);
  if (e.fin && llegada > e.fin) factible = false;
  return { horas, llegada, factible };
}

/** Límites del día de una fecha de recogida (@db.Date): el camión no sale antes ni termina después. */
export const jornada = (fechaRecogida: Date): { salida: Date; fin: Date } => ({
  salida: aHoraLocal(fechaRecogida, config.ruteo.horaMinSalida),
  fin: aHoraLocal(fechaRecogida, config.ruteo.horaFinRuta),
});

/** Franja sugerida al cliente cuando no elige hora: se busca su mejor recogida dentro de ella. */
export const franjaSugerida = (fechaRecogida: Date): Ventana => ({
  inicio: aHoraLocal(fechaRecogida, config.ruteo.jornadaInicio),
  fin: aHoraLocal(fechaRecogida, config.ruteo.jornadaFin),
});

/** "HH:MM" local del día de recogida. */
export function horaDelDia(fechaRecogida: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(aHoraLocal(fechaRecogida, h).getTime() + m * MINUTO);
}

export const ventanasDe = (pedidos: { id: number; ventanas: Ventanas | null }[]): Map<number, Ventanas> =>
  new Map(pedidos.flatMap((p) => (p.ventanas ? [[p.id, p.ventanas] as const] : [])));

/** Las cuatro horas opcionales del cliente ("HH:MM"). */
export type HorarioPedido = { recogidaDesde?: string; recogidaHasta?: string; entregaDesde?: string; entregaHasta?: string };

/** RF-03.7: lo que el cliente deja vacío toma el límite de la jornada (recogida en la franja; entrega hasta HORA_FIN_RUTA). */
export function ventanasPedidas(fechaRecogida: Date, h: HorarioPedido): Ventanas {
  const franja = franjaSugerida(fechaRecogida);
  const { salida, fin } = jornada(fechaRecogida);
  const o = (hhmm: string | undefined, porDefecto: Date) => (hhmm ? horaDelDia(fechaRecogida, hhmm) : porDefecto);
  const conEntrega = h.entregaDesde !== undefined || h.entregaHasta !== undefined;
  return {
    recogida: { inicio: o(h.recogidaDesde, franja.inicio), fin: o(h.recogidaHasta, franja.fin) },
    entrega: conEntrega ? { inicio: o(h.entregaDesde, salida), fin: o(h.entregaHasta, fin) } : null,
  };
}

const corta = (w: Ventana) => w.fin.getTime() - w.inicio.getTime() < HORA;

/** El motivo por el que las ventanas no se pueden cumplir, o null si están bien. */
export function validarVentanas({ recogida, entrega }: Ventanas): string | null {
  if (corta(recogida)) return "La ventana de recogida debe durar al menos 1 hora";
  if (!entrega) return null;
  if (entrega.fin <= recogida.inicio) return "La entrega no puede terminar antes de que empiece la recogida";
  return corta(entrega) ? "La ventana de entrega debe durar al menos 1 hora" : null;
}
