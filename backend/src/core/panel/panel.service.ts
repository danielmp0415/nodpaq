import { prisma } from "../../db.js";
import type { Prisma } from "@prisma/client";
import { fechaLocal, inicioDeMes, parsearFecha } from "../../lib/fechas.js";
import { erroresRecientes } from "../../http/erroresNavegador.js";
import { resumenAbiertas } from "../../ruteo/incidencias.service.js";
import { round2 } from "../../ruteo/pricing.js";
import { listarRutas, ocupacionMedia } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { filtroPedidos } from "../alcance.js";
import { EstadoFactura, EstadoLiquidacion, EstadoPedido, EstadoRuta, EstadoTransportista } from "../estados.js";
import { COBRABLES } from "../../pagos/cobros.service.js";
import { buscarPedidos, type PedidoDTO } from "../pedidos/pedidos.service.js";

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
async function agregados(where: Prisma.PedidoWhereInput, desde: Date): Promise<Agregados> {
  const [porEstado, delMes] = await Promise.all([
    prisma.pedido.groupBy({ by: ["creadoPorId", "estado"], where, _count: { _all: true }, _sum: precios }),
    prisma.pedido.groupBy({ by: ["creadoPorId"], where: { AND: [where, { creadoEn: { gte: desde }, estado: { not: EstadoPedido.CANCELADO } }] }, _sum: precios }),
  ]);
  return {
    estados: porEstado.map((g) => ({ creadoPorId: g.creadoPorId, estado: g.estado, n: g._count._all, ...montos(g._sum, g.estado) })),
    mes: delMes.map((g) => ({ creadoPorId: g.creadoPorId, ...montos(g._sum) })),
  };
}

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
    const t = delMes({ estados: a.estados.filter(deEsta), mes: a.mes.filter(deEsta) });
    return { id: s.id, nombre: s.nombre, direccion: s.direccion, usuarios: s._count.usuarios, ...t, gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes) };
  });
  return { usuarios: usuarios.length, porSucursal };
}

const rutasDe = async (where: Prisma.PedidoWhereInput) =>
  (await prisma.pedido.findMany({ where: { AND: [where, { rutaId: { not: null } }] }, distinct: ["rutaId"], select: { rutaId: true } })).map((p) => p.rutaId!);

export async function panelEmpresa(u: UsuarioSesion, ahora = new Date()) {
  const where = filtroPedidos(u);
  const a = await agregados(where, inicioDeMes(ahora));
  const [{ proximaRecogida, recientes }, ocupacion, empresa] = await Promise.all([
    destacados(where, ahora), rutasDe(where).then(ocupacionMedia), u.rol === "ADMIN_CLIENTE" ? datosDeEmpresa(u.clienteId ?? -1, a) : {},
  ]);
  const t = delMes(a);
  const individualTotal = suma(a.estados, "individual");
  return {
    pedidosActivos: t.pedidosActivos, asignados: cuenta(a.estados, porRecoger), enTransito: cuenta(a.estados, [EstadoPedido.EN_TRANSITO]), proximaRecogida,
    gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes), ahorroTotal: round2(individualTotal - suma(a.estados, "cotizado")),
    individualTotal: round2(individualTotal), ocupacionMedia: ocupacion, ...empresa, recientes,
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

const aNumero = (d: { toNumber(): number } | null) => d?.toNumber() ?? 0;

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
async function finanzasDePlataforma(ahora: Date) {
  const [comision, porPagar, facturas, cobrado] = await Promise.all([
    prisma.liquidacion.aggregate({ where: { ruta: { fechaSalida: { gte: inicioDeMes(ahora) } } }, _sum: { comision: true } }),
    prisma.liquidacion.aggregate({ where: { estado: EstadoLiquidacion.PENDIENTE }, _sum: { montoNeto: true } }),
    prisma.factura.groupBy({ by: ["estado"], where: { estado: { in: COBRABLES } }, _count: true, _sum: { total: true } }),
    prisma.pago.aggregate({ where: { estado: "APROBADO", fecha: { gte: inicioDeMes(ahora) } }, _count: true, _sum: { monto: true } }),
  ]);
  const rechazadas = facturas.find((f) => f.estado === EstadoFactura.PENDIENTE_PAGO);
  return {
    comisionMes: aNumero(comision._sum.comision), porPagarTransportistas: aNumero(porPagar._sum.montoNeto),
    porCobrar: round2(facturas.reduce((s, f) => s + aNumero(f._sum.total), 0)),
    cobrosRechazados: rechazadas?._count ?? 0, montoRechazado: aNumero(rechazadas?._sum.total ?? null),
    cobradoMes: aNumero(cobrado._sum.monto), cobrosMes: cobrado._count,
  };
}

export async function panelPlataforma(ahora = new Date()) {
  const [pedidos, rutasDeHoy, ocupacionPromedio, pendientes, incidencias, finanzas, errores] = await Promise.all([
    pedidosDePlataforma(), listarRutas({}, fechaLocal(ahora)), ocupacionMedia(null), pendientesDePlataforma(), resumenAbiertas(),
    finanzasDePlataforma(ahora), erroresRecientes(ahora),
  ]);
  const contar = (estado: EstadoRuta) => rutasDeHoy.filter((r) => r.estado === estado).length;
  return {
    pedidosActivos: pedidos.pedidosActivos, enRuta: pedidos.enRuta,
    rutasHoy: rutasDeHoy.length, enCursoHoy: contar(EstadoRuta.EN_CURSO), programadasHoy: contar(EstadoRuta.PROGRAMADA), ocupacionPromedio,
    ...pendientes, ...incidencias, ...finanzas, ...errores, ahorroTotal: pedidos.ahorroTotal, rutasDeHoy,
  };
}
