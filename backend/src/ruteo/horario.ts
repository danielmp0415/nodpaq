import { config } from "../config.js";
import { aHoraLocal } from "../lib/fechas.js";
import type { FnDistancia, Parada } from "./insercion.js";

/** `hora`: la acordada con el cliente (centro de la ventana); la franja sugerida no tiene. */
export type Ventana = { inicio: Date; fin: Date; hora?: Date };
export type Horario = { horas: Date[]; llegada: Date; factible: boolean };
/** `fin` ausente = sin límite (reasignación en curso: la ruta ya salió y no se puede descartar). */
type Entrada = { minutos: FnDistancia; salida: Date; ventanas?: Map<number, Ventana>; fin?: Date };

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Desde cuándo se puede hacer la parada `i` (0 = sin espera) y hasta cuándo (Infinity = sin límite). */
function limites(p: Parada, i: number, c: { e: Entrada; aLaHoraAcordada: boolean }): { desde: number; hasta: number } {
  const v = p.tipo === "RECOGIDA" ? c.e.ventanas?.get(p.pedidoId) : undefined;
  if (!v) return { desde: 0, hasta: Infinity };
  const desde = i === 0 && c.aLaHoraAcordada ? (v.hora ?? v.inicio) : v.inicio;
  return { desde: desde.getTime(), hasta: v.fin.getTime() };
}

function recorrer(sec: Parada[], e: Entrada, aLaHoraAcordada: boolean): Horario {
  const parada = config.ruteo.minutosPorParada * MINUTO;
  let t = e.salida.getTime();
  let factible = true;
  const horas = sec.map((p, i) => {
    if (i > 0) t += e.minutos(sec[i - 1], p) * MINUTO + parada;
    const { desde, hasta } = limites(p, i, { e, aLaHoraAcordada });
    t = Math.max(t, desde);
    if (t > hasta) factible = false;
    return new Date(t);
  });
  const llegada = new Date(t + parada);
  if (e.fin && llegada > e.fin) factible = false;
  return { horas, llegada, factible };
}

/** RF-05.4 con ventanas: cada parada suma el viaje desde la anterior más MINUTOS_POR_PARADA y se llega tras la última.
 * En una RECOGIDA con ventana el camión espera si llega antes; no es factible si llega después del fin de la ventana
 * o si termina después de `fin`. La primera parada va a su hora acordada (no hay por qué llegar antes) y solo se
 * adelanta al inicio de su ventana si así no se cumplen las demás. */
export function simularHorario(sec: Parada[], e: Entrada): Horario {
  const acordada = recorrer(sec, e, true);
  return acordada.factible ? acordada : recorrer(sec, e, false);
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

/** Ventana garantizada: la hora acordada ± VENTANA_HORAS. */
export function ventanaAlrededor(hora: Date): Ventana {
  const margen = config.ruteo.ventanaHoras * HORA;
  return { inicio: new Date(hora.getTime() - margen), fin: new Date(hora.getTime() + margen), hora };
}

/** La ventana guardada en BD (simétrica): la hora acordada es su centro. */
export const ventanaGuardada = (inicio: Date, fin: Date): Ventana =>
  ({ inicio, fin, hora: new Date((inicio.getTime() + fin.getTime()) / 2) });

/** "HH:MM" local del día de recogida. */
export function horaDelDia(fechaRecogida: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(aHoraLocal(fechaRecogida, h).getTime() + m * MINUTO);
}

export const ventanasDe = (pedidos: { id: number; ventana: Ventana | null }[]): Map<number, Ventana> =>
  new Map(pedidos.flatMap((p) => (p.ventana ? [[p.id, p.ventana] as const] : [])));
