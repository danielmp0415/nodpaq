import { describe, expect, it } from "vitest";
import { aHoraLocal, corteDe, diaLocal, formatearFecha, parsearFecha } from "../src/lib/fechas.js";

describe("fechas", () => {
  it("parsearFecha y corteDe no se corren de día por UTC", () => {
    const f = parsearFecha("2026-12-10");
    expect(f.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    const corte = corteDe(f); // HORA_CORTE=18 en TZ America/Santo_Domingo
    expect([corte.getFullYear(), corte.getMonth(), corte.getDate(), corte.getHours()]).toEqual([2026, 11, 9, 18]);
  });

  it("corteDe cruza el cambio de mes", () => {
    const corte = corteDe(parsearFecha("2027-01-01"));
    expect([corte.getFullYear(), corte.getMonth(), corte.getDate()]).toEqual([2026, 11, 31]);
  });

  it("aHoraLocal usa el día de la fecha UTC a la hora local indicada", () => {
    const d = aHoraLocal(parsearFecha("2026-12-10"), 7);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 10, 7]);
  });

  it("diaLocal da los límites del día calendario local", () => {
    const { gte, lt } = diaLocal(new Date(2026, 11, 10, 15, 30));
    expect(gte).toEqual(new Date(2026, 11, 10));
    expect(lt).toEqual(new Date(2026, 11, 11));
  });

  it("formatearFecha es la inversa de parsearFecha", () => {
    expect(formatearFecha(parsearFecha("2026-02-28"))).toBe("2026-02-28");
  });
});
