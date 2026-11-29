export const EstadoPedido = {
  PENDIENTE: "PENDIENTE",
  ASIGNADO: "ASIGNADO",
  PROGRAMADO: "PROGRAMADO",
  EN_TRANSITO: "EN_TRANSITO",
  ENTREGADO: "ENTREGADO",
} as const;
export type EstadoPedido = (typeof EstadoPedido)[keyof typeof EstadoPedido];

export const EstadoRuta = {
  ABIERTA: "ABIERTA",
  PROGRAMADA: "PROGRAMADA",
  EN_CURSO: "EN_CURSO",
  COMPLETADA: "COMPLETADA",
} as const;
export type EstadoRuta = (typeof EstadoRuta)[keyof typeof EstadoRuta];

export const EstadoTransportista = {
  PENDIENTE: "PENDIENTE",
  APROBADO: "APROBADO",
  RECHAZADO: "RECHAZADO",
} as const;
export type EstadoTransportista = (typeof EstadoTransportista)[keyof typeof EstadoTransportista];

export const EstadoIncidencia = {
  ABIERTA: "ABIERTA",
  EN_PROCESO: "EN_PROCESO",
  RESUELTA: "RESUELTA",
} as const;
export type EstadoIncidencia = (typeof EstadoIncidencia)[keyof typeof EstadoIncidencia];

export const EstadoFactura = {
  EMITIDA: "EMITIDA", // la ruta cerró; se cobra al completarla
  PAGADA: "PAGADA",
  PENDIENTE_PAGO: "PENDIENTE_PAGO", // la pasarela rechazó el cobro; el cliente puede reintentar
  ANULADA: "ANULADA",
} as const;

export const EstadoSucursal = { ACTIVA: "ACTIVA" } as const;

export const EstadoUsuario = { ACTIVO: "ACTIVO", INACTIVO: "INACTIVO" } as const;
