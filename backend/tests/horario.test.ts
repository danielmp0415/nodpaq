import { describe, expect, it } from "vitest";
import { franjaSugerida, horaDelDia, jornada, simularHorario, validarVentanas, ventanasPedidas, type Ventana, type Ventanas } from "../src/ruteo/horario.js";
import type { FnDistancia, Parada } from "../src/ruteo/insercion.js";
import { parsearFecha } from "../src/lib/fechas.js";

const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });
const sesenta: FnDistancia = () => 60; // 60 min entre paradas (+ 20 de parada)
const dia = parsearFecha("2026-12-10");
const a = (hhmm: string) => horaDelDia(dia, hhmm);
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const { salida, fin } = jornada(dia);
const v = (inicio: string, hasta: string): Ventana => ({ inicio: a(inicio), fin: a(hasta) });
const solo = (recogida: Ventana, entrega: Ventana | null = null): Ventanas => ({ recogida, entrega });

describe("simularHorario", () => {
  it("sin ventanas: la primera parada a la salida y cada una suma viaje + parada", () => {
    const h = simularHorario([R(1), E(1)], { minutos: sesenta, salida });
    expect(h.horas.map(hhmm)).toEqual(["06:00", "07:20"]);
    expect(hhmm(h.llegada)).toBe("07:40");
    expect(h.factible).toBe(true);
  });

  it("el camión espera el inicio de cada ventana de recogida", () => {
    const ventanas = new Map([[1, solo(v("10:00", "12:00"))], [2, solo(v("13:00", "15:00"))]]);
    const h = simularHorario([R(1), R(2), E(1), E(2)], { minutos: sesenta, salida, ventanas, fin });
    expect(h.horas.map(hhmm)).toEqual(["10:00", "13:00", "14:20", "15:40"]);
    expect(h.factible).toBe(true);
  });

  it("una recogida que llega después del fin de su ventana no es factible", () => {
    const ventanas = new Map([[1, solo(v("10:00", "12:00"))], [2, solo(v("09:00", "10:30"))]]);
    expect(simularHorario([R(1), R(2), E(1), E(2)], { minutos: sesenta, salida, ventanas, fin }).factible).toBe(false);
  });

  it("entrega: no es factible si llega después de su fin y espera si llega antes de su inicio", () => {
    const tarde = new Map([[1, solo(v("14:00", "17:00"), v("06:00", "15:00"))]]);
    const h = simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas: tarde, fin });
    expect(h.horas.map(hhmm)).toEqual(["14:00", "15:20"]);
    expect(h.factible).toBe(false);
    const temprano = new Map([[1, solo(v("09:00", "17:00"), v("13:00", "22:00"))]]);
    const h2 = simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas: temprano, fin });
    expect(h2.horas.map(hhmm)).toEqual(["09:00", "13:00"]);
    expect(h2.factible).toBe(true);
  });

  it("no es factible si termina después del fin de la jornada; sin `fin` (reasignación) sí", () => {
    const ventanas = new Map([[1, solo(v("21:00", "22:00"))]]);
    expect(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas, fin }).factible).toBe(false);
    expect(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas }).factible).toBe(true);
  });

  it("la franja sugerida empieza a su inicio", () => {
    const ventanas = new Map([[1, solo(franjaSugerida(dia))]]);
    expect(hhmm(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas, fin }).horas[0])).toBe("09:00");
  });
});

describe("ventanasPedidas y validarVentanas", () => {
  const texto = (w: Ventana | null) => w && [hhmm(w.inicio), hhmm(w.fin)];
  it("lo que se deja vacío toma la franja (recogida 9–17) y la jornada (entrega hasta las 22)", () => {
    const vacio = ventanasPedidas(dia, {});
    expect(texto(vacio.recogida)).toEqual(["09:00", "17:00"]);
    expect(vacio.entrega).toBeNull();
    const parcial = ventanasPedidas(dia, { recogidaDesde: "11:00", entregaHasta: "16:00" });
    expect(texto(parcial.recogida)).toEqual(["11:00", "17:00"]);
    expect(texto(parcial.entrega)).toEqual(["06:00", "16:00"]);
    expect(texto(ventanasPedidas(dia, { entregaDesde: "18:00" }).entrega)).toEqual(["18:00", "22:00"]);
  });

  it("rechaza ventanas de menos de 1 h y una entrega que termina antes de que empiece la recogida", () => {
    expect(validarVentanas(ventanasPedidas(dia, {}))).toBeNull();
    expect(validarVentanas(ventanasPedidas(dia, { recogidaDesde: "11:00", entregaHasta: "10:00" }))).toBe("La entrega no puede terminar antes de que empiece la recogida");
    expect(validarVentanas(ventanasPedidas(dia, { recogidaDesde: "10:00", recogidaHasta: "10:30" }))).toBe("La ventana de recogida debe durar al menos 1 hora");
    expect(validarVentanas(ventanasPedidas(dia, { entregaDesde: "15:00", entregaHasta: "15:45" }))).toBe("La ventana de entrega debe durar al menos 1 hora");
    expect(validarVentanas(ventanasPedidas(dia, { recogidaDesde: "10:00", recogidaHasta: "11:00" }))).toBeNull();
  });
});
