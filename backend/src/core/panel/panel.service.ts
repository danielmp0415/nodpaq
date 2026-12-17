import { prisma } from "../../db.js";
import type { Prisma } from "@prisma/client";
import { fechaLocal, parsearFecha } from "../../lib/fechas.js";
import { claveMes, porMes, rangoDeMes, ultimos12 } from "../../lib/meses.js";
import { erroresRecientes } from "../../http/erroresNavegador.js";
import { resumenAbiertas } from "../../ruteo/incidencias.service.js";
import { round2 } from "../../ruteo/pricing.js";
import { listarRutas, ocupacionMedia } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { filtroPedidos } from "../alcance.js";
import { EstadoFactura, EstadoLiquidacion, EstadoPedido, EstadoRuta, EstadoTransportista } from "../estados.js";
import { COBRABLES } from "../../pagos/cobros.service.js";
import { buscarPedidos, type PedidoDTO } from "../pedidos/pedidos.service.js";
import { reclamosAbiertos } from "../reclamos/reclamos.service.js";

const terminados: string[] = [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO];
const porRecoger: string[] = [EstadoPedido.ASIGNADO, EstadoPedido.PROGRAMADO];

type Montos = { cotizado: number; individual: number };
type Grupo = Montos & { creadoPorId: number; estado: string; n: number };
type Agregados = { estados: Grupo[]; mes: (Montos & { creadoPorId: number })[] };
type Sumas = { precioCotizado: Prisma.Decimal | null; precioIndividual: Prisma.Decimal | null };

// Un cancelado no gasta ni ahorra (su cargo, si lo hubo, va en su factura).
const montos = (s: Sumas, estado?: string): Montos => estado === EstadoPedido.CANCELADO
  ? { cotizado: 0, individual: 0 }
  : { cotizado: s.precioCotizado?.toNumber() ?? 0, individual: s.precioIndividual?.toNumber() ?? 0 };
const precios = { precioCotizado: true, precioIndividual: true } as const;

/** Las sumas las hace la base: por usuario y estado (todo) y por usuario (lo del mes). Pocas filas, sea cual sea el volumen. */
async function agregados(where: Prisma.PedidoWhereInput, rango: { gte: Date; lt: Date }): Promise<Agregados> {
  const [porEstado, delMes] = await Promise.all([
    prisma.pedido.groupBy({ by: ["creadoPorId", "estado"], where, _count: { _all: true }, _sum: precios }),
    prisma.pedido.groupBy({ by: ["creadoPorId"], where: { AND: [where, { creadoEn: rango, estado: { not: EstadoPedido.CANCELADO } }] }, _sum: precios }),
  ]);
  return {
    estados: porEstado.map((g) => ({ creadoPorId: g.creadoPorId, estado: g.estado, n: g._count._all, ...montos(g._sum, g.estado) })),
    mes: delMes.map((g) => ({ creadoPorId: g.creadoPorId, ...montos(g._sum) })),
  };
}

const aNumero = (d: { toNumber(): number } | null) => d?.toNumber() ?? 0;
const suma = (filas: Montos[], k: keyof Montos) => filas.reduce((s, f) => s + f[k], 0);
const cuenta = (gs: Grupo[], estados: string[], dentro = true) => gs.filter((g) => estados.includes(g.estado) === dentro).reduce((s, g) => s + g.n, 0);

/** Activos y montos del mes (sin redondear). */
function delMes(a: Agregados) {
  const gastoMes = suma(a.mes, "cotizado");
  return { pedidosActivos: cuenta(a.estados, terminados, false), gastoMes, ahorroMes: suma(a.mes, "individual") - gastoMes };
}

/** La próxima recogida (desde hoy) y los 4 pedidos más nuevos. */
async function destacados(where: Prisma.PedidoWhereInput, ahora: Date): Promise<{ proximaRecogida: PedidoDTO | null; recientes: PedidoDTO[] }> {
  const hoy = parsearFecha(fechaLocal(ahora));
  const [proxima, recientes] = await Promise.all([
    buscarPedidos({ where: { AND: [where, { estado: { in: porRecoger }, fechaRecogida: { gte: hoy } }] }, orderBy: [{ fechaRecogida: "asc" }, { id: "asc" }], take: 1 }),
    buscarPedidos({ where, orderBy: [{ creadoEn: "desc" }, { id: "desc" }], take: 4 }),
  ]);
  return { proximaRecogida: proxima[0] ?? null, recientes };
}

/** Solo AC: usuarios de la empresa y una fila por sucursal (también las que no tienen pedidos). */
async function datosDeEmpresa(empresaId: number, a: Agregados) {
  const [usuarios, sucursales] = await Promise.all([
    prisma.usuarioCliente.findMany({ where: { empresaId }, select: { id: true, sucursalId: true } }),
    prisma.sucursal.findMany({ where: { empresaId }, include: { _count: { select: { usuarios: true } } }, orderBy: { id: "asc" } }),
  ]);
  const sucursalDe = new Map(usuarios.map((x) => [x.id, x.sucursalId]));
  const porSucursal = sucursales.map((s) => {
    const deEsta = (g: { creadoPorId: number }) => sucursalDe.get(g.creadoPorId) === s.id;
    const estados = a.estados.filter(deEsta);
    const t = delMes({ estados, mes: a.mes.filter(deEsta) });
    return {
      id: s.id, nombre: s.nombre, direccion: s.direccion, usuarios: s._count.usuarios, ...t, gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes),
      ahorroTotal: round2(suma(estados, "individual") - suma(estados, "cotizado")),
    };
  });
  return { usuarios: usuarios.length, porSucursal };
}

const rutasDe = async (where: Prisma.PedidoWhereInput) =>
  (await prisma.pedido.findMany({ where: { AND: [where, { rutaId: { not: null } }] }, distinct: ["rutaId"], select: { rutaId: true } })).map((p) => p.rutaId!);

/** Pedidos, gasto y ahorro de los últimos 12 meses (sin cancelados en gasto/ahorro). shortcut: agrupa en JS; con decenas de miles de pedidos, agrupar en SQL. */
async function serieEmpresa(where: Prisma.PedidoWhereInput, ahora: Date) {
  const meses = ultimos12(ahora);
  const creadoEn = { gte: rangoDeMes(meses[0]).gte, lt: rangoDeMes(meses[11]).lt };
  const filas = await prisma.pedido.findMany({ where: { AND: [where, { creadoEn }] }, select: { creadoEn: true, estado: true, precioCotizado: true, precioIndividual: true } });
  const sinCancelados = filas.filter((f) => f.estado !== EstadoPedido.CANCELADO);
  const pedidos = porMes(filas, { fecha: (f) => f.creadoEn, valor: () => 1 }, meses);
  const gasto = porMes(sinCancelados, { fecha: (f) => f.creadoEn, valor: (f) => aNumero(f.precioCotizado) }, meses);
  const individual = porMes(sinCancelados, { fecha: (f) => f.creadoEn, valor: (f) => aNumero(f.precioIndividual) }, meses);
  return meses.map((mes, i) => ({ mes, pedidos: pedidos[i], gasto: round2(gasto[i]), ahorro: round2(individual[i] - gasto[i]) }));
}

export async function panelEmpresa(u: UsuarioSesion, mes?: string, ahora = new Date()) {
  const where = filtroPedidos(u);
  const a = await agregados(where, rangoDeMes(mes ?? claveMes(ahora)));
  const [{ proximaRecogida, recientes }, ocupacion, empresa, serie, porEstado] = await Promise.all([
    destacados(where, ahora), rutasDe(where).then(ocupacionMedia), u.rol === "ADMIN_CLIENTE" ? datosDeEmpresa(u.clienteId ?? -1, a) : {},
    serieEmpresa(where, ahora), pedidosPorEstado(mes ?? claveMes(ahora), where),
  ]);
  const t = delMes(a);
  const individualTotal = suma(a.estados, "individual");
  return {
    pedidosActivos: t.pedidosActivos, asignados: cuenta(a.estados, porRecoger), enTransito: cuenta(a.estados, [EstadoPedido.EN_TRANSITO]), proximaRecogida,
    gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes), ahorroTotal: round2(individualTotal - suma(a.estados, "cotizado")),
    individualTotal: round2(individualTotal), ocupacionMedia: ocupacion, ...empresa, recientes, serie, pedidosPorEstado: porEstado,
  };
}

async function pedidosDePlataforma() {
  const [pedidosActivos, enRuta, precios] = await Promise.all([
    prisma.pedido.count({ where: { estado: { notIn: terminados } } }),
    prisma.pedido.count({ where: { estado: EstadoPedido.EN_TRANSITO } }),
    prisma.pedido.aggregate({ where: { estado: { not: EstadoPedido.CANCELADO } }, _sum: { precioCotizado: true, precioIndividual: true } }),
  ]);
  const { precioCotizado, precioIndividual } = precios._sum;
  return { pedidosActivos, enRuta, ahorroTotal: round2((precioIndividual?.toNumber() ?? 0) - (precioCotizado?.toNumber() ?? 0)) };
}

/** Lo que espera al admin: solicitudes de transportistas y liquidaciones sin cuenta bancaria o cuya última transferencia falló. */
async function pendientesDePlataforma() {
  const pendiente = { estado: EstadoTransportista.PENDIENTE };
  const [transportistasPendientes, masAntiguo, sinCuenta, fallidas] = await Promise.all([
    prisma.transportista.count({ where: pendiente }),
    prisma.transportista.findFirst({ where: pendiente, orderBy: [{ creadoEn: "asc" }, { id: "asc" }], select: { creadoEn: true } }),
    prisma.liquidacion.aggregate({
      where: { estado: EstadoLiquidacion.PENDIENTE, transportista: { cuentaBancaria: null } }, _count: true, _sum: { montoNeto: true },
    }),
    prisma.liquidacion.aggregate({ where: { estado: EstadoLiquidacion.PENDIENTE, falloEn: { not: null } }, _count: true, _sum: { montoNeto: true } }),
  ]);
  return {
    transportistasPendientes, pendienteMasAntiguo: masAntiguo?.creadoEn.toISOString() ?? null,
    liquidacionesSinCuenta: sinCuenta._count, montoSinCuenta: aNumero(sinCuenta._sum.montoNeto),
    transferenciasFallidas: fallidas._count, montoFallido: aNumero(fallidas._sum.montoNeto),
  };
}

/** Dinero: comisión de las rutas que salieron este mes, lo cobrado este mes, lo que falta cobrar a los clientes y lo que falta pagar a los transportistas. */
async function finanzasDePlataforma(mes: string) {
  const rango = rangoDeMes(mes);
  const [comision, porPagar, facturas, cobrado] = await Promise.all([
    prisma.liquidacion.aggregate({ where: { ruta: { fechaSalida: rango } }, _sum: { comision: true } }),
    prisma.liquidacion.aggregate({ where: { estado: EstadoLiquidacion.PENDIENTE }, _sum: { montoNeto: true } }),
    prisma.factura.groupBy({ by: ["estado"], where: { estado: { in: COBRABLES } }, _count: true, _sum: { total: true } }),
    prisma.pago.aggregate({ where: { estado: "APROBADO", fecha: rango }, _count: true, _sum: { monto: true } }),
  ]);
  const rechazadas = facturas.find((f) => f.estado === EstadoFactura.PENDIENTE_PAGO);
  return {
    comisionMes: aNumero(comision._sum.comision), porPagarTransportistas: aNumero(porPagar._sum.montoNeto),
    porCobrar: round2(facturas.reduce((s, f) => s + aNumero(f._sum.total), 0)),
    cobrosRechazados: rechazadas?._count ?? 0, montoRechazado: aNumero(rechazadas?._sum.total ?? null),
    cobradoMes: aNumero(cobrado._sum.monto), cobrosMes: cobrado._count,
  };
}

/** Una consulta por fuente con los 12 meses; shortcut: agrupa en JS las filas de 12 meses; con decenas de miles, agrupar en SQL (date_trunc). */
async function seriePlataforma(ahora: Date) {
  const meses = ultimos12(ahora);
  const rango = { gte: rangoDeMes(meses[0]).gte, lt: rangoDeMes(meses[11]).lt };
  const [pedidos, rutas, liquidaciones, pagos] = await Promise.all([
    prisma.pedido.findMany({ where: { creadoEn: rango }, select: { creadoEn: true } }),
    prisma.ruta.findMany({ where: { fechaSalida: rango }, select: { fechaSalida: true } }),
    prisma.liquidacion.findMany({ where: { ruta: { fechaSalida: rango } }, select: { comision: true, ruta: { select: { fechaSalida: true } } } }),
    prisma.pago.findMany({ where: { estado: "APROBADO", fecha: rango }, select: { fecha: true, monto: true } }),
  ]);
  const pedidosN = porMes(pedidos, { fecha: (f) => f.creadoEn, valor: () => 1 }, meses);
  const rutasN = porMes(rutas, { fecha: (f) => f.fechaSalida, valor: () => 1 }, meses);
  const comision = porMes(liquidaciones, { fecha: (f) => f.ruta.fechaSalida, valor: (f) => f.comision.toNumber() }, meses);
  const cobrado = porMes(pagos, { fecha: (f) => f.fecha, valor: (f) => f.monto.toNumber() }, meses);
  return meses.map((mes, i) => ({ mes, pedidos: pedidosN[i], rutas: rutasN[i], comision: round2(comision[i]), cobrado: round2(cobrado[i]) }));
}

/** Pedidos creados en el mes elegido (dentro de `donde`), por estado (solo los que tienen alguno). */
async function pedidosPorEstado(mes: string, donde: Prisma.PedidoWhereInput = {}) {
  const grupos = await prisma.pedido.groupBy({ by: ["estado"], where: { AND: [donde, { creadoEn: rangoDeMes(mes) }] }, _count: true });
  return grupos.map((g) => ({ estado: g.estado, n: g._count })).sort((a, b) => b.n - a.n || a.estado.localeCompare(b.estado));
}

export async function panelPlataforma(mes?: string, ahora = new Date()) {
  const elegido = mes ?? claveMes(ahora);
  const [pedidos, rutasDeHoy, ocupacionPromedio, pendientes, incidencias, finanzas, errores, serie, porEstado, reclamos] = await Promise.all([
    pedidosDePlataforma(), listarRutas({}, fechaLocal(ahora)), ocupacionMedia(null), pendientesDePlataforma(), resumenAbiertas(),
    finanzasDePlataforma(elegido), erroresRecientes(ahora), seriePlataforma(ahora), pedidosPorEstado(elegido), reclamosAbiertos(),
  ]);
  const contar = (estado: EstadoRuta) => rutasDeHoy.filter((r) => r.estado === estado).length;
  return {
    pedidosActivos: pedidos.pedidosActivos, enRuta: pedidos.enRuta,
    rutasHoy: rutasDeHoy.length, enCursoHoy: contar(EstadoRuta.EN_CURSO), programadasHoy: contar(EstadoRuta.PROGRAMADA), ocupacionPromedio,
    ...pendientes, ...incidencias, ...finanzas, ...errores, ahorroTotal: pedidos.ahorroTotal, rutasDeHoy,
    serie, pedidosPorEstado: porEstado, reclamosAbiertos: reclamos,
  };
}
