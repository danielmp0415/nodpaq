import { api } from "./cliente";
import type { IncidenciaDTO } from "./incidencias";
import type { RutaDTO } from "./rutas";
import type { Camion, FilaPuntualidad, Puntualidad, Sucursal } from "./tipos";

// Copiado de backend/src/core/panel/panel.service.ts (panelPlataforma).
export type PanelPlataformaDTO = {
  pedidosActivos: number; enRuta: number;
  rutasHoy: number; enCursoHoy: number; programadasHoy: number; atrasadasHoy: number;
  /** Fracción 0–1 de las rutas que ya salieron, con salida en el mes elegido. */
  ocupacionMes: number;
  puntualidad: Puntualidad;
  /** Con entregas en el mes, del mejor al peor; `puntaje` 0–1 promedia calificación (sobre 5) y puntualidad. */
  ranking: (FilaPuntualidad & { calificacion: number | null; puntaje: number })[];
  /** Salen mañana con menos del 40 % del camión. */
  rutasPocoOcupadas: number;
  /** De los pedidos creados en el mes elegido, sin cancelados. */
  ahorroMes: number;
  transportistasPendientes: number;
  /** Instante ISO de la solicitud pendiente más antigua. */
  pendienteMasAntiguo: string | null;
  incidenciasAbiertas: number;
  /** Reclamos de clientes sin resolver. */
  reclamosAbiertos: number;
  ultimaIncidencia: IncidenciaDTO | null;
  /** Rutas con alguna incidencia abierta. */
  rutasConIncidencia: number[];
  /** Liquidaciones pendientes que el pago automático salta: el transportista no tiene cuenta bancaria. */
  liquidacionesSinCuenta: number;
  montoSinCuenta: number;
  /** Liquidaciones pendientes cuya última transferencia falló. */
  transferenciasFallidas: number;
  montoFallido: number;
  /** Errores del navegador de las últimas 24 h y el más reciente. */
  erroresNavegador: number;
  /** Solo la página: el texto lo manda el navegador sin verificar y no va al panel. */
  ultimoErrorNavegador: { ruta: string } | null;
  /** Comisión de las rutas que salieron en el mes elegido. */
  comisionMes: number;
  /** Neto de las liquidaciones pendientes. */
  porPagarTransportistas: number;
  /** Facturas emitidas o con el cobro rechazado. */
  porCobrar: number;
  cobrosRechazados: number;
  montoRechazado: number;
  /** Pagos aprobados en el mes elegido. */
  cobradoMes: number;
  cobrosMes: number;
  ahorroTotal: number;
  rutasDeHoy: RutaDTO[];
  /** 12 meses que terminan en el actual; comisión, cobrado y ahorro en RD$; ocupación, fracción 0–1. */
  serie: { mes: string; pedidos: number; rutas: number; comision: number; cobrado: number; ahorro: number; ocupacion: number }[];
  /** Pedidos del mes elegido por estado. */
  pedidosPorEstado: { estado: string; n: number }[];
};

export type EstadoTransportista = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "SUSPENDIDO";

export type TransportistaDTO = {
  id: number; razonSocial: string; rnc: string; contacto: string; correo: string; provincia: string; direccion: string;
  estado: EstadoTransportista; camiones: number; creadoEn: string; calificacion: number | null;
};

export type CamionOpcion = {
  placa: string; transportista: string; capacidadPesoKg: number; capacidadVolumenM3: number;
  conductorLibre: { id: number; nombre: string };
};

export const obtenerPanelPlataforma = (mes: string) => api<PanelPlataformaDTO>(`/panel/plataforma?mes=${mes}`);

// Copiado de backend/src/pagos/cobros.service.ts (facturasPorCobrar).
export type EstadoCobro = "EMITIDA" | "PENDIENTE_PAGO" | "PAGADA";
export type FacturaPorCobrarDTO = {
  id: number; pedidoId: number; empresa: string; empresaId: number; total: number; estado: EstadoCobro; emitidaEn: string; ultimoIntento: string | null;
};

// Copiado de backend/src/http/erroresNavegador.ts (GET /errores-cliente).
export type ErrorNavegadorDTO = {
  id: number; fecha: string; tipo: "render" | "error" | "promesa"; mensaje: string; ruta: string; stack: string | null; cuenta: string | null;
};

export const listarErroresNavegador = () => api<ErrorNavegadorDTO[]>("/errores-cliente");

export const listarCobros = () => api<FacturaPorCobrarDTO[]>("/cobros");

// Copiado de backend/src/admin/empresas.service.ts.
export type EstadoEmpresa = "ACTIVO" | "SUSPENDIDA";
export type EmpresaDTO = {
  id: number; nombre: string; nombreComercial: string | null; rnc: string; contacto: string | null; correo: string | null;
  estado: EstadoEmpresa; creadoEn: string; usuarios: number; sucursales: number;
};
export type UsuarioEmpresaDTO = {
  id: number; nombre: string; email: string; telefono: string | null; activo: boolean;
  /** Lo bloqueó la plataforma: su empresa no puede reactivarlo. */
  bloqueado: boolean;
  rol: "ADMIN_CLIENTE" | "CLIENTE"; sucursal: string | null;
};

export const listarEmpresas = () => api<EmpresaDTO[]>("/admin/empresas");
export type UsuarioTransportistaDTO = {
  id: number; nombre: string; email: string; telefono: string | null; rol: "ADMIN_TRANSPORTISTA" | "CONDUCTOR"; activo: boolean; bloqueado: boolean;
};
export const camionesDeTransportista = (id: number) => api<Camion[]>(`/admin/transportistas/${id}/camiones`);
export const usuariosDeTransportista = (id: number) => api<UsuarioTransportistaDTO[]>(`/admin/transportistas/${id}/usuarios`);
export const activarUsuarioDeTransportista = (transportistaId: number, id: number, activo: boolean) =>
  api<void>(`/admin/transportistas/${transportistaId}/usuarios/${id}`, { metodo: "PATCH", cuerpo: { activo } });
export const sucursalesDeEmpresa = (id: number) => api<Sucursal[]>(`/admin/empresas/${id}/sucursales`);
export const usuariosDeEmpresa = (id: number) => api<UsuarioEmpresaDTO[]>(`/admin/empresas/${id}/usuarios`);
export const cambiarEstadoEmpresa = (id: number, estado: EstadoEmpresa) =>
  api<void>(`/admin/empresas/${id}`, { metodo: "PATCH", cuerpo: { estado } });
export const activarUsuarioDeEmpresa = (empresaId: number, id: number, activo: boolean) =>
  api<void>(`/admin/empresas/${empresaId}/usuarios/${id}`, { metodo: "PATCH", cuerpo: { activo } });

export const listarTransportistas = (estado?: EstadoTransportista) =>
  api<TransportistaDTO[]>(`/admin/transportistas${estado ? `?estado=${estado}` : ""}`);

export const revisarTransportista = (id: number, estado: "APROBADO" | "RECHAZADO") =>
  api<void>(`/admin/transportistas/${id}`, { metodo: "PATCH", cuerpo: { estado } });

export const suspenderTransportista = (id: number, suspendido: boolean) =>
  api<void>(`/admin/transportistas/${id}/suspension`, { metodo: "PATCH", cuerpo: { suspendido } });

export const camionesParaReasignar = (incidenciaId: number) => api<CamionOpcion[]>(`/incidencias/${incidenciaId}/camiones`);

export const reasignar = (incidenciaId: number, placa: string) =>
  api<IncidenciaDTO>(`/incidencias/${incidenciaId}/reasignar`, { metodo: "POST", cuerpo: { placa } });
