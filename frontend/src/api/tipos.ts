import type { Reclamo } from "./reclamos";

export type Rol = "ADMIN_PLATAFORMA" | "ADMIN_TRANSPORTISTA" | "CONDUCTOR" | "ADMIN_CLIENTE" | "CLIENTE";

type Organizacion = {
  tipo: "EMPRESA" | "TRANSPORTISTA";
  id: number;
  nombre: string;
  rnc: string;
  contacto: string | null;
  correo: string | null;
  provincia?: string | null;
  direccion?: string | null;
  logo?: boolean; // la empresa subió un logo (GET /perfil/logo)
  estado: string;
  cuentaBancaria?: CuentaBancariaDTO | null;
};
export type CuentaBancariaDTO = { banco: string; tipo: "AHORROS" | "CORRIENTE"; titular: string; ultimos4: string };
export type TarjetaPago = { id: number; marca: string; ultimos4: string; mes: number; anio: number; titular: string; predeterminada: boolean };

export type PerfilDTO = {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  rol: Rol;
  dosPasosActivo: boolean;
  organizacion: Organizacion | null;
  sucursal: { id: number; nombre: string } | null;
  conductor: { cedula: string; licencia: string } | null;
};

export type ModeloCamion = "carga" | "trailer";
export type Apariencia = { modelo: ModeloCamion; color: string };
/** De la licencia o del seguro (RF-05.9): POR_VENCER desde 30 días antes. */
export type EstadoDocumento = "SIN_FECHA" | "VENCIDO" | "POR_VENCER" | "VIGENTE";
type Seguro = { vencimientoPoliza: string | null; estadoPoliza: EstadoDocumento };
export type Camion = { placa: string; capacidadVolumenM3: number; capacidadPesoKg: number; costoPorKm: number } & Apariencia & Seguro;
export type NuevoCamion = Omit<Camion, keyof Apariencia | keyof Seguro> & Partial<Apariencia> & { vencimientoPoliza?: string };

export type RegistroEmpresa = {
  razonSocial: string;
  nombreComercial?: string;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  sucursal: { nombre: string; provincia: string; municipio?: string; direccion: string };
  nombreUsuario: string;
  telefono?: string;
  email: string;
  password: string;
  aceptaTerminos: true;
};

export type RegistroTransportista = {
  razonSocial: string;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  provincia: string;
  direccion: string;
  nombreUsuario: string;
  telefono?: string;
  email: string;
  password: string;
  aceptaTerminos: true;
};

export type Punto = { direccion: string; provincia: string; lat: number; lng: number };

export type Sucursal = {
  id: number; nombre: string; provincia: string; municipio: string | null; direccion: string; lat: number | null; lng: number | null;
  esPrincipal: boolean; estado: string; usuarios: number; pedidosMes: number;
  encargado?: { id: number; nombre: string; telefono: string | null } | null; // su teléfono es el contacto de recogida
};

export type NuevoPedido = {
  origen: Punto; destino: Punto; volumenM3: number; pesoKg: number; bultos: number; fechaRecogida: string; descripcion?: string;
  horario?: Horario; // RF-03.7: lo que se deja vacío toma el límite de la jornada
  destinatario: Destinatario;
};
export type Destinatario = { nombre: string; telefono: string; correo?: string | null };

export type Ventana = { inicio: string; fin: string };
export type IncidenciaPedido = { tipo: string; estado: string; creadaEn: string; resueltaEn: string | null; notaResolucion: string | null };
/** Las cuatro horas opcionales del pedido ("HH:MM"). */
export type Horario = { recogidaDesde?: string; recogidaHasta?: string; entregaDesde?: string; entregaHasta?: string };

/** Vista previa de POST /pedidos/cotizacion: no guarda nada. */
export type Cotizacion = { precio: number; precioIndividual: number; rutaNueva: boolean; horaRecogida: string; ventana: Ventana; ventanaEntrega: Ventana | null };

export type EstadoPedido = "ASIGNADO" | "PROGRAMADO" | "EN_TRANSITO" | "ENTREGADO" | "EN_DEVOLUCION" | "DEVUELTO" | "CANCELADO";
/** DEVOLUCION: tras una entrega fallida, la vuelta al punto de recogida al final de la ruta. */
export type TipoParada = "RECOGIDA" | "ENTREGA" | "DEVOLUCION";
export type MotivoNoEntrega = "AUSENTE" | "RECHAZADO" | "DIRECCION" | "OTRO";
export type Intento = { motivo: MotivoNoEntrega; nota: string | null; en: string; tieneFoto: boolean; devueltoEn: string | null; devueltoA: string | null };

/** Evidencia al recoger (RF-07.7); null en las recogidas de antes. */
export type Recogida = { bultos: number; nota: string | null; tieneFoto: boolean };

export type PedidoDTO = {
  id: number;
  estado: EstadoPedido;
  sucursal: { id: number; nombre: string } | null;
  creadoPor: { id: number; nombre: string };
  origen: Punto;
  destino: Punto;
  volumenM3: number;
  pesoKg: number;
  bultos: number;
  descripcion: string | null;
  fechaRecogida: string;
  rutaId: number | null;
  /** Quién lo lleva; null sin ruta (cancelado). Con la ruta abierta el camión aún puede cambiar al cerrarla. */
  transporte: { placa: string; conductor: string; transportista: { id: number; nombre: string } } | null;
  precioCotizado: number;
  precioIndividual: number;
  ahorro: number;
  tonKm: number;
  participacion: number;
  horaRecogidaEstimada: string | null;
  ventanaRecogida: Ventana | null;
  ventanaEntrega: Ventana | null; // null: sin ventana de entrega
  destinatario: Destinatario | null; // null en pedidos anteriores a ese dato
  cargoCancelacion: { porcentaje: number; monto: number } | null; // null: ya no se puede cancelar
  codigoEntrega?: string;
  recogidoEn: string | null;
  entrega: { en: string; recibidoPor: string; bultosCompletos: boolean; nota: string | null; tieneFoto: boolean } | null;
  intento?: Intento | null; // entrega fallida (RF-07.6)
  recogida?: Recogida | null;
  creadoEn: string;
  calificacion: Calificacion | null; // solo en pedidos entregados y ya calificados
  incidencias: IncidenciaPedido[]; // del pedido y de su ruta, sin el detalle del conductor
  reclamo: Reclamo | null;
};

export type Calificacion = { notaConductor: number; notaServicio: number; comentario: string | null };

export type Candidata = {
  opcion: number;
  resultado: "GANADORA" | "VALIDA" | "DESCARTADA";
  motivo: "CAPACIDAD_PESO" | "CAPACIDAD_VOLUMEN" | "PARADAS" | "DESVIO" | "HORARIO" | null;
  deltaKm: number | null;
  costoInsercion: number | null;
  libreVolumenM3: number;
  librePesoKg: number;
};
export type Evaluacion = { candidatas: Candidata[]; rutaNueva: boolean; duracionMs: number };

export type Ocupacion = {
  capacidadPesoKg: number; capacidadVolumenM3: number; cargas: { etiqueta: string; pesoKg: number; volumenM3: number }[];
};

export type ParadaPlan = {
  orden: number; tipo: TipoParada; lat: number; lng: number; horaEstimada: string | null; completadaEn: string | null;
  propia: boolean; direccion?: string; pedidoId?: number;
};

export type PlanRuta = {
  rutaId: number;
  estado: string;
  estadoOperativo: "EN_CONSOLIDACION" | "PROGRAMADA" | "EN_CURSO" | "COMPLETADA";
  progreso: { hechas: number; total: number };
  distanciaTotalKm: number;
  paradas: ParadaPlan[];
  ocupacion: Ocupacion;
};

export type EstadoFactura = "EMITIDA" | "PAGADA" | "PENDIENTE_PAGO" | "ANULADA";

export type FacturaDTO = {
  numero: string;
  ncf: string | null; // comprobante fiscal B01; null si se emitió sin NCF
  emitidaEn: string;
  estado: EstadoFactura;
  pago: { estado: "APROBADO" | "RECHAZADO"; fecha: string; referencia: string | null; metodo: string } | null;
  pedido: PedidoDTO;
  empresa: { nombre: string; rnc: string };
  tarjeta: { marca: string; ultimos4: string } | null; // la predeterminada de la empresa, a la que se cobra
  ruta: { id: number; placa: string; fechaRecogida: string } | null; // null: cargo de un pedido cancelado
  desglose: {
    distanciaPedidoKm: number; tonKm: number; costoRuta: number; participacion: number; precio: number;
    precioIndividual: number; ahorro: number; itbis: number; total: number;
  };
};

export type SucursalPanel = { id: number; nombre: string; direccion: string; usuarios: number; pedidosActivos: number; gastoMes: number; ahorroMes: number; ahorroTotal: number };

/** Entregas del mes elegido y qué fracción (0–1) llegó a tiempo: hasta 30 min después de la hora avisada; null sin entregas. */
export type Puntualidad = { entregas: number; puntualidad: number | null };
export type FilaPuntualidad = { id: number; nombre: string; entregas: number; puntualidad: number };
export type PedidoEnCamino = PedidoDTO & { horaEntregaEstimada: string | null };
/** Cuántos pedidos esperan algo del cliente y el más antiguo. */
export type PorAtender = { n: number; pedidoId: number | null };
// `porSucursal`, los cobros, la tarjeta y las invitaciones solo llegan para ADMIN_CLIENTE; `ocupacionMedia` es una fracción 0–1; `totalPedidos` no cuenta los cancelados.
export type PanelEmpresaDTO = {
  pedidosActivos: number; totalPedidos: number; asignados: number; enTransito: number; proximaRecogida: PedidoDTO | null;
  gastoMes: number; ahorroMes: number; ahorroTotal: number; individualTotal: number; ocupacionMedia: number; puntualidad: Puntualidad;
  enDevolucion: PorAtender; conReclamo: PorAtender; sinCalificar: PorAtender;
  cobrosRechazados?: number; montoRechazado?: number; sinTarjeta?: boolean; usuariosInvitados?: number;
  porSucursal?: SucursalPanel[];
  /** En tránsito, el que llega antes primero (hasta 10). */
  enCamino: PedidoEnCamino[]; recientes: PedidoDTO[];
  serie: { mes: string; pedidos: number; gasto: number; ahorro: number }[]; pedidosPorEstado: { estado: string; n: number }[];
};
