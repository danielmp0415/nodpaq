import type { Evaluacion, Ocupacion, ParadaPlan, PedidoDTO, PlanRuta, Sucursal } from "../api/tipos";

export const pedidoFalso = (extra: Partial<PedidoDTO> = {}): PedidoDTO => ({
  id: 148, estado: "ASIGNADO", sucursal: { id: 2, nombre: "Santiago" }, creadoPor: { id: 1, nombre: "Ana" },
  origen: { direccion: "Calle del Sol 5, Santiago", provincia: "Santiago", lat: 19.45, lng: -70.69 },
  destino: { direccion: "Villa Mella, Santo Domingo Norte", provincia: "Santo Domingo", lat: 18.553, lng: -69.905 },
  volumenM3: 3, pesoKg: 800, bultos: 12, descripcion: null, fechaRecogida: "2026-11-20", rutaId: 34, transporte: null,
  precioCotizado: 1612.8, precioIndividual: 2176, ahorro: 563.2, tonKm: 10, participacion: 0.3,
  horaRecogidaEstimada: null, ventanaRecogida: null, ventanaEntrega: null, destinatario: { nombre: "Luis Gómez", telefono: "809-555-0199" }, cargoCancelacion: { porcentaje: 0.2, monto: 322.56 }, codigoEntrega: "123456", recogidoEn: null, entrega: null, intento: null, recogida: null, creadoEn: "2026-11-19T12:00:00Z", calificacion: null, incidencias: [], reclamo: null,
  ...extra,
});

export const evaluacionFalsa = (extra: Partial<Evaluacion> = {}): Evaluacion => ({
  candidatas: [
    { opcion: 1, resultado: "DESCARTADA", motivo: "CAPACIDAD_VOLUMEN", deltaKm: null, costoInsercion: null, libreVolumenM3: 1.3, librePesoKg: 900 },
    { opcion: 2, resultado: "DESCARTADA", motivo: "DESVIO", deltaKm: 18.6, costoInsercion: null, libreVolumenM3: 8, librePesoKg: 2000 },
    { opcion: 3, resultado: "GANADORA", motivo: null, deltaKm: 4.2, costoInsercion: 310, libreVolumenM3: 5, librePesoKg: 900 },
  ],
  rutaNueva: false,
  duracionMs: 1800,
  ...extra,
});

export const ocupacionFalsa: Ocupacion = {
  capacidadPesoKg: 5000, capacidadVolumenM3: 20,
  cargas: [{ etiqueta: "TÚ", pesoKg: 800, volumenM3: 3 }, { etiqueta: "B", pesoKg: 1100, volumenM3: 5 }, { etiqueta: "C", pesoKg: 2200, volumenM3: 7 }],
};

export const planFalso: PlanRuta = {
  rutaId: 34, estado: "ABIERTA", estadoOperativo: "EN_CONSOLIDACION", progreso: { hechas: 0, total: 6 },
  distanciaTotalKm: 42, paradas: [], ocupacion: ocupacionFalsa,
};

const sucursal = (extra: Partial<Sucursal>): Sucursal => ({
  id: 1, nombre: "Principal", provincia: "Distrito Nacional", municipio: null, direccion: "Av. 27 de Febrero 100",
  lat: 18.47, lng: -69.93, esPrincipal: true, estado: "ACTIVA", usuarios: 2, pedidosMes: 4, ...extra,
});

export const sucursalesFalsas: Sucursal[] = [
  sucursal({}),
  sucursal({ id: 2, nombre: "Santiago", provincia: "Santiago", direccion: "Calle del Sol 5, Santiago", lat: 19.45, lng: -70.69, esPrincipal: false }),
];

// Ruta de 4 paradas: la recogida y la entrega propias en los extremos; las ajenas sin dirección.
export const paradasFalsas: ParadaPlan[] = [
  { orden: 0, tipo: "RECOGIDA", lat: 18.4, lng: -70.1, horaEstimada: null, completadaEn: null, propia: true, direccion: "Parque Industrial de Haina", pedidoId: 148 },
  { orden: 1, tipo: "RECOGIDA", lat: 18.47, lng: -69.9, horaEstimada: null, completadaEn: null, propia: false },
  { orden: 2, tipo: "ENTREGA", lat: 18.5, lng: -69.8, horaEstimada: null, completadaEn: null, propia: false },
  { orden: 3, tipo: "ENTREGA", lat: 18.43, lng: -69.67, horaEstimada: null, completadaEn: null, propia: true, direccion: "Zona Franca Las Américas", pedidoId: 148 },
];
