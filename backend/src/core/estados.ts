export const EstadoPedido = {
  PENDIENTE: "PENDIENTE",
  ASIGNADO: "ASIGNADO",
  PROGRAMADO: "PROGRAMADO",
  EN_TRANSITO: "EN_TRANSITO",
  ENTREGADO: "ENTREGADO",
  EN_DEVOLUCION: "EN_DEVOLUCION", // no se pudo entregar: la carga sigue en el camión y vuelve al origen al final de la ruta
  DEVUELTO: "DEVUELTO", // la carga volvió al origen; se cobra completo
  CANCELADO: "CANCELADO", // sale de su ruta (rutaId = null); su factura, si la hay, es el cargo por cancelar
} as const;
export type EstadoPedido = (typeof EstadoPedido)[keyof typeof EstadoPedido];
/** Pedidos que ya no ocupan el camión ni esperan nada de la ruta. EN_DEVOLUCION no: la carga sigue a bordo. */
export const TERMINADOS: string[] = [EstadoPedido.ENTREGADO, EstadoPedido.DEVUELTO, EstadoPedido.CANCELADO];

export const EstadoRuta = {
  ABIERTA: "ABIERTA",
  PROGRAMADA: "PROGRAMADA",
  EN_CURSO: "EN_CURSO",
  COMPLETADA: "COMPLETADA",
  CANCELADA: "CANCELADA", // se cancelaron todos sus pedidos: no ocupa camión ni conductor
} as const;

/** Rutas que ocupan camión y conductor ese día. */
export const rutaVigente = { estado: { not: EstadoRuta.CANCELADA } };
export type EstadoRuta = (typeof EstadoRuta)[keyof typeof EstadoRuta];

export const EstadoTransportista = {
  PENDIENTE: "PENDIENTE",
  APROBADO: "APROBADO",
  RECHAZADO: "RECHAZADO",
  SUSPENDIDO: "SUSPENDIDO", // lo suspendió la plataforma: sin rutas nuevas y sus usuarios no entran; reactivado vuelve a APROBADO
} as const;
export type EstadoTransportista = (typeof EstadoTransportista)[keyof typeof EstadoTransportista];

export const EstadoIncidencia = {
  ABIERTA: "ABIERTA",
  EN_PROCESO: "EN_PROCESO",
  RESUELTA: "RESUELTA",
} as const;
export type EstadoIncidencia = (typeof EstadoIncidencia)[keyof typeof EstadoIncidencia];
/** Tipo de incidencia que solo crea el transportista con «No puedo hacer esta ruta» (RF-05.8); el cliente y el conductor no lo ven. */
export const TIPO_RECHAZO = "Transportista no disponible";

export const EstadoLiquidacion = {
  PENDIENTE: "PENDIENTE", // la ruta se completó; falta transferir al transportista
  PAGADA: "PAGADA",
} as const;

export const EstadoFactura = {
  EMITIDA: "EMITIDA", // la ruta cerró; se cobra al completarla
  PAGADA: "PAGADA",
  PENDIENTE_PAGO: "PENDIENTE_PAGO", // la pasarela rechazó el cobro; el cliente puede reintentar
  ANULADA: "ANULADA",
} as const;

/** INACTIVA: no se asigna a usuarios; solo sin usuarios activos o invitados ni pedidos en curso, y nunca la principal. */
export const EstadoSucursal = { ACTIVA: "ACTIVA", INACTIVA: "INACTIVA" } as const;

// BLOQUEADO: lo puso la plataforma y solo ella lo quita (el admin de la empresa no puede reactivarlo).
/** INVITADO: lo creó su administrador y aún no elige su contraseña (no entra hasta usar el enlace). */
export const EstadoUsuario = { ACTIVO: "ACTIVO", INACTIVO: "INACTIVO", BLOQUEADO: "BLOQUEADO", INVITADO: "INVITADO" } as const;
/** Empresa cliente. Suspendida, sus usuarios no entran (cuentan como INACTIVO) pero conservan su estado propio. */
export const EstadoEmpresa = { ACTIVO: "ACTIVO", SUSPENDIDA: "SUSPENDIDA" } as const;
export type EstadoEmpresa = (typeof EstadoEmpresa)[keyof typeof EstadoEmpresa];

const SUSPENDIDAS: string[] = [EstadoEmpresa.SUSPENDIDA, EstadoTransportista.SUSPENDIDO];

/** Estado con el que entra un usuario: el suyo, salvo que su organización (empresa o transportista) esté suspendida. */
export const estadoEfectivo = (u: { estado: string }, organizacion: { estado: string }) =>
  SUSPENDIDAS.includes(organizacion.estado) ? EstadoUsuario.INACTIVO : u.estado;

export const EstadoReclamo = { ABIERTO: "ABIERTO", RESUELTO: "RESUELTO" } as const;
export type EstadoReclamo = (typeof EstadoReclamo)[keyof typeof EstadoReclamo];
