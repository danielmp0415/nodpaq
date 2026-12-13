import type { ParadaRutaDTO, RutaDTO } from "../api/rutas";
import { diaLocal } from "../lib/formato";

/** Día local "YYYY-MM-DD" a `d` días de hoy (zona de la app). */
export const dia = (d = 0) => diaLocal(new Date(Date.now() + d * 864e5).toISOString());

export const paradaFalsa = (orden: number, [tipo, pedidoId]: [ParadaRutaDTO["tipo"], number], extra: Partial<ParadaRutaDTO> = {}): ParadaRutaDTO => ({
  orden, tipo, pedidoId, lat: 18.5, lng: -69.9, direccion: `Calle ${pedidoId}, Santo Domingo`, horaEstimada: "2026-11-12T13:30:00Z", completadaEn: null, recibidoPor: null,
  pesoKg: 1200, volumenM3: 4.5, bultos: 12, estadoPedido: "ASIGNADO",
  contacto: { empresa: `Empresa ${pedidoId}`, sucursal: "Central", telefono: "809-555-0101" }, ...extra,
});

export const rutaFalsa = (id: number, extra: Partial<RutaDTO> = {}): RutaDTO => ({
  id, estado: "PLANIFICADA", estadoOperativo: "EN_CURSO", progreso: { hechas: 0, total: 4 }, fechaRecogida: dia(), placa: "L-256038",
  conductor: { nombre: "Pedro Gómez", telefono: null }, distanciaTotalKm: 74, horaSalida: "2026-11-12T12:04:00.000Z",
  capacidadPesoKg: 5000, capacidadVolumenM3: 24,
  paradas: [paradaFalsa(0, ["RECOGIDA", 140]), paradaFalsa(1, ["RECOGIDA", 142]), paradaFalsa(2, ["ENTREGA", 142]), paradaFalsa(3, ["ENTREGA", 140])],
  ...extra,
});
