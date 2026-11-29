import { describe, expect, it } from "vitest";
import { franjaSugerida, horaDelDia, jornada, simularHorario, ventanaAlrededor, ventanaGuardada } from "../src/ruteo/horario.js";
import type { FnDistancia, Parada } from "../src/ruteo/insercion.js";
import { parsearFecha } from "../src/lib/fechas.js";

const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });
const sesenta: FnDistancia = () => 60; // 60 min entre paradas (+ 20 de parada)
const dia = parsearFecha("2026-12-10");
const a = (hhmm: string) => horaDelDia(dia, hhmm);
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const { salida, fin } = jornada(dia);

describe("simularHorario", () => {
  it("sin ventanas: la primera parada a la salida y cada una suma viaje + parada", () => {
    const h = simularHorario([R(1), E(1)], { minutos: sesenta, salida });
    expect(h.horas.map(hhmm)).toEqual(["06:00", "07:20"]);
    expect(hhmm(h.llegada)).toBe("07:40");
    expect(h.factible).toBe(true);
  });

  it("la primera parada va a la hora acordada y el camión espera la ventana de las siguientes", () => {
    const ventanas = new Map([[1, ventanaAlrededor(a("10:00"))], [2, ventanaAlrededor(a("13:00"))]]);
    const h = simularHorario([R(1), R(2), E(1), E(2)], { minutos: sesenta, salida, ventanas, fin });
    expect(h.horas.map(hhmm)).toEqual(["10:00", "11:30", "12:50", "14:10"]);
    expect(h.factible).toBe(true);
  });

  it("si a la hora acordada no se cumple otra ventana, la primera se adelanta al inicio de la suya", () => {
    const ventanas = new Map([[1, ventanaAlrededor(a("10:00"))], [2, ventanaAlrededor(a("08:00"))]]);
    const h = simularHorario([R(1), R(2), E(1), E(2)], { minutos: sesenta, salida, ventanas, fin });
    expect(h.horas.map(hhmm).slice(0, 2)).toEqual(["08:30", "09:50"]);
    expect(h.factible).toBe(false); // 09:50 > 09:30: ni adelantando se cumple
    const holgada = new Map([[1, ventanaAlrededor(a("10:00"))], [2, ventanaAlrededor(a("09:20"))]]);
    const h2 = simularHorario([R(1), R(2), E(1), E(2)], { minutos: sesenta, salida, ventanas: holgada, fin });
    expect(h2.horas.map(hhmm).slice(0, 2)).toEqual(["08:30", "09:50"]);
    expect(h2.factible).toBe(true);
  });

  it("no es factible si termina después del fin de la jornada", () => {
    // Ni adelantando al inicio de la ventana (20:30) alcanza: entrega 21:50, llegada 22:10.
    const ventanas = new Map([[1, ventanaAlrededor(a("22:00"))]]);
    expect(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas, fin }).factible).toBe(false);
    // Sin `fin` (reasignación de una ruta en curso) no se descarta.
    expect(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas }).factible).toBe(true);
  });

  it("la franja sugerida empieza a su inicio (sin hora acordada)", () => {
    const ventanas = new Map([[1, franjaSugerida(dia)]]);
    expect(hhmm(simularHorario([R(1), E(1)], { minutos: sesenta, salida, ventanas, fin }).horas[0])).toBe("09:00");
  });
});

describe("ventanas", () => {
  it("ventanaAlrededor es la hora ± 1.5 h y ventanaGuardada recupera la hora acordada", () => {
    const v = ventanaAlrededor(a("14:00"));
    expect([hhmm(v.inicio), hhmm(v.fin)]).toEqual(["12:30", "15:30"]);
    expect(ventanaGuardada(v.inicio, v.fin)).toEqual(v);
  });
});
