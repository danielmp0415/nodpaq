import { prisma } from "../../db.js";
import { fechaLocal, inicioDeMes, parsearFecha } from "../../lib/fechas.js";
import { resumenAbiertas } from "../../ruteo/incidencias.service.js";
import { round2 } from "../../ruteo/pricing.js";
import { listarRutas, ocupacionMedia } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { filtroPedidos } from "../alcance.js";
import { EstadoLiquidacion, EstadoPedido, EstadoRuta, EstadoTransportista } from "../estados.js";
import { buscarPedidos, type PedidoDTO } from "../pedidos/pedidos.service.js";

type Fila = {
  id: number; estado: string; creadoEn: Date; fechaRecogida: Date; rutaId: number | null;
  cotizado: number; individual: number; sucursalId: number | null;
};

// shortcut: suma en memoria, pasar a groupBy si una empresa supera unos miles de pedidos
async function pedidosDelAlcance(u: UsuarioSesion): Promise<Fila[]> {
  const filas = await prisma.pedido.findMany({
    where: filtroPedidos(u),
    select: {
      id: true, estado: true, creadoEn: true, fechaRecogida: true, rutaId: true, precioCotizado: true, precioIndividual: true,
      creadoPor: { select: { sucursalId: true } },
    },
  });
  // Un cancelado no gasta ni ahorra (su cargo, si lo hubo, va en su factura).
  const monto = (f: { estado: string }, d: { toNumber(): number } | null) => (f.estado === EstadoPedido.CANCELADO ? 0 : d?.toNumber() ?? 0);
  return filas.map(({ precioCotizado, precioIndividual, creadoPor, ...f }) => ({
    ...f, cotizado: monto(f, precioCotizado), individual: monto(f, precioIndividual), sucursalId: creadoPor.sucursalId,
  }));
}

const suma = (filas: Fila[], valor: (f: Fila) => number) => filas.reduce((s, f) => s + valor(f), 0);
const terminados: string[] = [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO];
const porRecoger: string[] = [EstadoPedido.ASIGNADO, EstadoPedido.PROGRAMADO];

/** Activos y montos del mes (sin redondear) de un grupo de pedidos. */
function delMes(filas: Fila[], desde: Date) {
  const mes = filas.filter((f) => f.creadoEn >= desde);
  const gastoMes = suma(mes, (f) => f.cotizado);
  return { pedidosActivos: filas.filter((f) => !terminados.includes(f.estado)).length, gastoMes, ahorroMes: suma(mes, (f) => f.individual) - gastoMes };
}

/** La próxima recogida (desde hoy) y los 4 pedidos más nuevos, como PedidoDTO. */
async function destacados(filas: Fila[], ahora: Date): Promise<{ proximaRecogida: PedidoDTO | null; recientes: PedidoDTO[] }> {
  const hoy = parsearFecha(fechaLocal(ahora));
  const proxima = filas
    .filter((f) => porRecoger.includes(f.estado) && f.fechaRecogida >= hoy)
    .sort((a, b) => a.fechaRecogida.getTime() - b.fechaRecogida.getTime() || a.id - b.id)[0];
  const recientes = [...filas].sort((a, b) => b.creadoEn.getTime() - a.creadoEn.getTime() || b.id - a.id).slice(0, 4);
  const ids = [...recientes, ...(proxima ? [proxima] : [])].map((f) => f.id);
  const dtos = new Map((await buscarPedidos({ where: { id: { in: ids } } })).map((p) => [p.id, p]));
  return { proximaRecogida: proxima ? dtos.get(proxima.id)! : null, recientes: recientes.map((f) => dtos.get(f.id)!) };
}

/** Solo AC: usuarios de la empresa y una fila por sucursal (también las que no tienen pedidos). */
async function datosDeEmpresa(empresaId: number, filas: Fila[], desde: Date) {
  const [usuarios, sucursales] = await Promise.all([
    prisma.usuarioCliente.count({ where: { empresaId } }),
    prisma.sucursal.findMany({ where: { empresaId }, include: { _count: { select: { usuarios: true } } }, orderBy: { id: "asc" } }),
  ]);
  const porSucursal = sucursales.map((s) => {
    const t = delMes(filas.filter((f) => f.sucursalId === s.id), desde);
    return { id: s.id, nombre: s.nombre, direccion: s.direccion, usuarios: s._count.usuarios, ...t, gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes) };
  });
  return { usuarios, porSucursal };
}

export async function panelEmpresa(u: UsuarioSesion, ahora = new Date()) {
  const filas = await pedidosDelAlcance(u);
  const desde = inicioDeMes(ahora);
  const rutaIds = [...new Set(filas.flatMap((f) => (f.rutaId === null ? [] : [f.rutaId])))];
  const [{ proximaRecogida, recientes }, ocupacion, empresa] = await Promise.all([
    destacados(filas, ahora), ocupacionMedia(rutaIds), u.rol === "ADMIN_CLIENTE" ? datosDeEmpresa(u.clienteId ?? -1, filas, desde) : {},
  ]);
  const t = delMes(filas, desde);
  const individualTotal = suma(filas, (f) => f.individual);
  return {
    pedidosActivos: t.pedidosActivos, asignados: filas.filter((f) => porRecoger.includes(f.estado)).length,
    enTransito: filas.filter((f) => f.estado === EstadoPedido.EN_TRANSITO).length, proximaRecogida,
    gastoMes: round2(t.gastoMes), ahorroMes: round2(t.ahorroMes), ahorroTotal: round2(individualTotal - suma(filas, (f) => f.cotizado)),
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

/** Lo que espera al admin: solicitudes de transportistas y liquidaciones que el pago automático salta por no haber cuenta bancaria. */
async function pendientesDePlataforma() {
  const pendiente = { estado: EstadoTransportista.PENDIENTE };
  const [transportistasPendientes, masAntiguo, sinCuenta] = await Promise.all([
    prisma.transportista.count({ where: pendiente }),
    prisma.transportista.findFirst({ where: pendiente, orderBy: [{ creadoEn: "asc" }, { id: "asc" }], select: { creadoEn: true } }),
    prisma.liquidacion.aggregate({
      where: { estado: EstadoLiquidacion.PENDIENTE, transportista: { cuentaBancaria: null } }, _count: true, _sum: { montoNeto: true },
    }),
  ]);
  return {
    transportistasPendientes, pendienteMasAntiguo: masAntiguo?.creadoEn.toISOString() ?? null,
    liquidacionesSinCuenta: sinCuenta._count, montoSinCuenta: sinCuenta._sum.montoNeto?.toNumber() ?? 0,
  };
}

export async function panelPlataforma(ahora = new Date()) {
  const [pedidos, rutasDeHoy, ocupacionPromedio, pendientes, incidencias] = await Promise.all([
    pedidosDePlataforma(), listarRutas({}, fechaLocal(ahora)), ocupacionMedia(null), pendientesDePlataforma(), resumenAbiertas(),
  ]);
  const contar = (estado: EstadoRuta) => rutasDeHoy.filter((r) => r.estado === estado).length;
  return {
    pedidosActivos: pedidos.pedidosActivos, enRuta: pedidos.enRuta,
    rutasHoy: rutasDeHoy.length, enCursoHoy: contar(EstadoRuta.EN_CURSO), programadasHoy: contar(EstadoRuta.PROGRAMADA), ocupacionPromedio,
    ...pendientes, ...incidencias, ahorroTotal: pedidos.ahorroTotal, rutasDeHoy,
  };
}
