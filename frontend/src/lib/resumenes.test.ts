import { expect, it } from "vitest";
import type { RutaDTO } from "../api/rutas";
import { ocupacion, resumenTransportista } from "./resumenes";

const ruta = (id: number, extra: Partial<RutaDTO>): RutaDTO => ({
  id, estado: "PLANIFICADA", estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 4 }, fechaRecogida: "2026-11-20", placa: "A",
  conductor: null, distanciaTotalKm: 10, horaSalida: "2026-11-20T11:30:00.000Z", capacidadPesoKg: 1, capacidadVolumenM3: 1, paradas: [], ...extra,
});
const camion = (placa: string) => ({ placa, capacidadPesoKg: 1, capacidadVolumenM3: 1, costoPorKm: 1, modelo: "carga" as const, color: "#FDBC22" });

it("resumenTransportista cuenta camiones disponibles y la próxima salida", () => {
  const rutas = [
    ruta(1, { placa: "A", fechaRecogida: "2026-11-19", estadoOperativo: "COMPLETADA" }),
    ruta(2, { placa: "B", fechaRecogida: "2026-11-21", estadoOperativo: "EN_CONSOLIDACION" }),
    ruta(3, { placa: "C", fechaRecogida: "2026-11-20", horaSalida: "2026-11-20T15:00:00.000Z" }),
    ruta(4, { placa: "C", fechaRecogida: "2026-11-20", horaSalida: "2026-11-20T11:00:00.000Z" }),
    ruta(5, { placa: "D", fechaRecogida: "2026-11-20", horaSalida: "2026-11-20T10:00:00.000Z", estadoOperativo: "EN_CURSO" }),
  ];
  const r = resumenTransportista(rutas, [camion("A"), camion("B"), camion("C"), camion("D")], new Date("2026-11-20T16:00:00.000Z"));
  expect(r).toMatchObject({ rutas: 5, abiertas: 1, programadas: 2, enCurso: 1, camiones: 4, disponibles: 1 });
  expect(r.proximaSalida?.id).toBe(4); // la 5 ya salió (EN_CURSO)
});

it("resumenTransportista sin rutas futuras no tiene próxima salida", () => {
  const r = resumenTransportista([ruta(1, { fechaRecogida: "2026-11-01" })], [camion("A")], new Date("2026-11-20T16:00:00.000Z"));
  expect(r.proximaSalida).toBeNull();
  expect(r.disponibles).toBe(1);
});

it("ocupacion con capacidad 0 es 0, no NaN", () => {
  expect(ocupacion(ruta(1, { capacidadPesoKg: 0, capacidadVolumenM3: 0 }))).toBe(0);
});

it("ocupacion toma la mayor fracción entre peso y volumen de las recogidas", () => {
  const parada = (tipo: "RECOGIDA" | "ENTREGA", pesoKg: number, volumenM3: number) => ({ tipo, pesoKg, volumenM3 }) as RutaDTO["paradas"][number];
  const paradas = [parada("RECOGIDA", 300, 2), parada("RECOGIDA", 200, 4), parada("ENTREGA", 300, 2)];
  expect(ocupacion(ruta(1, { capacidadPesoKg: 1000, capacidadVolumenM3: 10, paradas }))).toBe(0.6);
});
