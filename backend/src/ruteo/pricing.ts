import { config } from "../config.js";
import { costoSecuencia } from "./insercion.js";
import type { FnDistancia, Parada } from "./insercion.js";

export type Cotizacion = {
  precio: number;
  precioIndividual: number;
  distanciaPedidoKm: number;
  tonKm: number;
  costoRutaAlCotizar: number;
  participacion: number;
};

/** Pesos en kg cobrables (ver `pesoCobrable`). */
type Datos = { pesosKg: Map<number, number>; dist: FnDistancia; costoPorKm: number };

export const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Como los couriers: se cobra el mayor entre el peso real y el volumétrico (m³ × factor). */
export const pesoCobrable = (c: { pesoKg: number; volumenM3: number }): number =>
  Math.max(c.pesoKg, c.volumenM3 * config.ruteo.factorVolumetrico);

function pesoDe(pesosKg: Map<number, number>, id: number): number {
  const peso = pesosKg.get(id);
  if (peso === undefined) throw new Error(`falta el peso del pedido ${id}`);
  return peso;
}

/** Km recorridos en `sec` entre la RECOGIDA y la ENTREGA del pedido. */
function distanciaEnRuta(sec: Parada[], id: number, dist: FnDistancia): number {
  const i = sec.findIndex((p) => p.pedidoId === id && p.tipo === "RECOGIDA");
  const j = sec.findIndex((p) => p.pedidoId === id && p.tipo === "ENTREGA");
  if (i < 0 || j < i) throw new Error(`el pedido ${id} no está completo en la secuencia`);
  return costoSecuencia(sec.slice(i, j + 1), dist);
}

function participacionDe(sec: Parada[], pedidoId: number, datos: Datos): { part: number; tonKm: number; km: number } {
  const ids = [...new Set(sec.map((p) => p.pedidoId))];
  const filas = ids.map((id) => {
    const km = distanciaEnRuta(sec, id, datos.dist);
    const pesoKg = pesoDe(datos.pesosKg, id);
    return { id, km, pesoKg, tonKm: (pesoKg / 1000) * km };
  });
  const yo = filas.find((f) => f.id === pedidoId);
  if (!yo) throw new Error(`el pedido ${pedidoId} no está en la secuencia`);
  const totalTonKm = filas.reduce((a, f) => a + f.tonKm, 0);
  const totalKg = filas.reduce((a, f) => a + f.pesoKg, 0);
  // Sin ton-km (todo recogida=entrega) se reparte por peso para no dividir 0/0.
  const part = totalTonKm > 0 ? yo.tonKm / totalTonKm : yo.pesoKg / totalKg;
  return { part, tonKm: yo.tonKm, km: yo.km };
}

/** Prorratea el costo de la ruta entre sus pedidos según ton-km cobrables (carga real, no capacidad del camión).
 * Tope: nunca más que el envío solo, aunque la consolidación le alargue el recorrido dentro del camión. */
export function cotizar(sec: Parada[], pedidoId: number, datos: Datos): Cotizacion {
  const { part, tonKm, km } = participacionDe(sec, pedidoId, datos);
  const costoRuta = costoSecuencia(sec, datos.dist) * datos.costoPorKm;
  const directo = datos.dist({ pedidoId, tipo: "RECOGIDA" }, { pedidoId, tipo: "ENTREGA" });
  const precioIndividual = round2(directo * datos.costoPorKm);
  return {
    precio: Math.min(round2(costoRuta * part), precioIndividual),
    precioIndividual,
    distanciaPedidoKm: km,
    tonKm,
    costoRutaAlCotizar: round2(costoRuta),
    participacion: part,
  };
}

/** Precio vigente de todos los pedidos de la ruta: se recalcula cada vez que la ruta cambia. */
export function cotizarRuta(sec: Parada[], datos: Datos): Map<number, Cotizacion> {
  const ids = [...new Set(sec.map((p) => p.pedidoId))];
  return new Map(ids.map((id) => [id, cotizar(sec, id, datos)]));
}
