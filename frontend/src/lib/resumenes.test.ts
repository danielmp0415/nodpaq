import { expect, it } from "vitest";
import type { RutaDTO } from "../api/rutas";
import { resumenTransportista } from "./resumenes";

const ruta = (id: number, extra: Partial<RutaDTO>): RutaDTO => ({
  id, estado: "PLANIFICADA", estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 4 }, fechaRecogida: "2026-11-20", placa: "A",
  conductor: null, distanciaTotalKm: 10, horaSalida: "2026-11-20T11:30:00.000Z", capacidadPesoKg: 1, capacidadVolumenM3: 1, paradas: [], ...extra,
});
const camion = (placa: string) => ({ placa, capacidadPesoKg: 1, capacidadVolumenM3: 1, costoPorKm: 1 });

it("resumenTransportista cuenta camiones disponibles y la próxima salida", () => {
  const rutas = [
    ruta(1, { placa: "A", fechaRecogida: "2026-11-19", estadoOperativo: "COMPLETADA" }),
    ruta(2, { placa: "B", fechaRecogida: "2026-11-21", estadoOperativo: "EN_CONSOLIDACION" }),
    ruta(3, { placa: "C", fechaRecogida: "2026-11-20", horaSalida: "2026-11-20T15:00:00.000Z" }),
    ruta(4, { placa: "C", fechaRecogida: "2026-11-20", horaSalida: "2026-11-20T11:00:00.000Z" }),
  ];
  const r = resumenTransportista(rutas, [camion("A"), camion("B"), camion("C"), camion("D")], new Date("2026-11-20T16:00:00.000Z"));
  expect(r).toMatchObject({ rutas: 4, abiertas: 1, programadas: 2, camiones: 4, disponibles: 2 });
  expect(r.proximaSalida?.id).toBe(4);
});

it("resumenTransportista sin rutas futuras no tiene próxima salida", () => {
  const r = resumenTransportista([ruta(1, { fechaRecogida: "2026-11-01" })], [camion("A")], new Date("2026-11-20T16:00:00.000Z"));
  expect(r.proximaSalida).toBeNull();
  expect(r.disponibles).toBe(1);
});
