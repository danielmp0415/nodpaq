import { expect, it } from "vitest";
import type { RutaDTO } from "../api/rutas";
import { ocupacion } from "./resumenes";

const ruta = (id: number, extra: Partial<RutaDTO>): RutaDTO => ({
  id, estado: "PLANIFICADA", estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 4 }, fechaRecogida: "2026-11-20", placa: "A",
  conductor: null, distanciaTotalKm: 10, horaSalida: "2026-11-20T11:30:00.000Z", capacidadPesoKg: 1, capacidadVolumenM3: 1, paradas: [], ...extra,
});

it("ocupacion con capacidad 0 es 0, no NaN", () => {
  expect(ocupacion(ruta(1, { capacidadPesoKg: 0, capacidadVolumenM3: 0 }))).toBe(0);
});

it("ocupacion toma la mayor fracción entre peso y volumen de las recogidas", () => {
  const parada = (tipo: "RECOGIDA" | "ENTREGA", pesoKg: number, volumenM3: number) => ({ tipo, pesoKg, volumenM3 }) as RutaDTO["paradas"][number];
  const paradas = [parada("RECOGIDA", 300, 2), parada("RECOGIDA", 200, 4), parada("ENTREGA", 300, 2)];
  expect(ocupacion(ruta(1, { capacidadPesoKg: 1000, capacidadVolumenM3: 10, paradas }))).toBe(0.6);
});
