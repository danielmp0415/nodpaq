import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { codigoEntrega } from "../../lib/codigoEntrega.js";
import { EstadoPedido, EstadoUsuario } from "../estados.js";
import type { Coordenada } from "../../ruteo/distancias.js";
import type { Ventana, Ventanas } from "../../ruteo/horario.js";
import { pesoCobrable } from "../../ruteo/pricing.js";

// Lo que el módulo de ruteo puede leer de los pedidos (frontera RNF-05).
export type Punto = Coordenada & { direccion: string; provincia: string };
export type DatosRuteoPedido = {
  id: number;
  empresaId: number;
  origen: Punto;
  destino: Punto;
  pesoKg: number;
  volumenM3: number;
  fechaRecogida: Date;
  ventanas: Ventanas | null; // null: pedidos anteriores a las ventanas (sin restricción)
};

type Decimales = { id: number; lat: Prisma.Decimal | null; lng: Prisma.Decimal | null };

function coordenada({ id, lat, lng }: Decimales): Coordenada {
  if (lat === null || lng === null) throw new AppError(409, `El pedido ${id} no tiene coordenadas; no se puede consolidar su ruta`);
  return { lat: lat.toNumber(), lng: lng.toNumber() };
}

/** Ids de los pedidos asignados a la ruta (`db`: la transacción, si se llama dentro de una). */
export async function pedidosDeRuta(rutaId: number, db: Prisma.TransactionClient = prisma): Promise<number[]> {
  const filas = await db.pedido.findMany({ where: { rutaId }, select: { id: true }, orderBy: { id: "asc" } });
  return filas.map((p) => p.id);
}

/** Ruta de cada pedido que tiene una (los que no, no aparecen). */
export async function rutasDePedidos(ids: number[]): Promise<Map<number, number>> {
  const filas = await prisma.pedido.findMany({ where: { id: { in: ids }, rutaId: { not: null } }, select: { id: true, rutaId: true } });
  return new Map(filas.map((f) => [f.id, f.rutaId!]));
}

// Una cuenta desactivada pierde el acceso también por correo (como requireAuth y correosAdminsPlataforma).
const creadorActivo = { creadoPor: { estado: EstadoUsuario.ACTIVO } };

/** Correo de quien creó cada pedido, con los pedidos de cada correo (para avisar una vez por persona). */
export async function correosDeCreadores(ids: number[]): Promise<Map<string, number[]>> {
  const filas = await prisma.pedido.findMany({ where: { id: { in: ids }, ...creadorActivo }, select: { id: true, creadoPor: { select: { correo: true } } }, orderBy: { id: "asc" } });
  const porCorreo = new Map<string, number[]>();
  for (const f of filas) porCorreo.set(f.creadoPor.correo, [...(porCorreo.get(f.creadoPor.correo) ?? []), f.id]);
  return porCorreo;
}

/** Al cerrar la ruta (dentro de su transacción): ASIGNADO → PROGRAMADO. */
export async function marcarProgramados(tx: Prisma.TransactionClient, ids: number[]): Promise<void> {
  await tx.pedido.updateMany({ where: { id: { in: ids }, estado: EstadoPedido.ASIGNADO }, data: { estado: EstadoPedido.PROGRAMADO } });
}

export type Recotizacion = { precioCotizado: number; precioIndividual: number; distanciaCompartidaKm: number };

/** Al rearmar una ruta o cambiarle el camión (dentro de su transacción): precio vigente y km compartidos de cada pedido. */
export async function recotizarPedidos(tx: Prisma.TransactionClient, cambios: Map<number, Partial<Recotizacion>>): Promise<void> {
  for (const [id, data] of cambios) await tx.pedido.update({ where: { id }, data });
}

/** Quién recibió cada pedido entregado (para mostrarlo en la ruta). */
export async function recibidosDePedidos(ids: number[]): Promise<Map<number, string>> {
  const filas = await prisma.entrega.findMany({ where: { pedidoId: { in: ids } }, select: { pedidoId: true, recibidoPor: true } });
  return new Map(filas.map((e) => [e.pedidoId, e.recibidoPor]));
}

/** Ids de los pedidos de cada ruta, en una sola consulta. */
export async function pedidosDeRutas(rutaIds: number[]): Promise<Map<number, number[]>> {
  const filas = await prisma.pedido.findMany({ where: { rutaId: { in: rutaIds } }, select: { id: true, rutaId: true }, orderBy: { id: "asc" } });
  const porRuta = new Map(rutaIds.map((id): [number, number[]] => [id, []]));
  for (const f of filas) porRuta.get(f.rutaId!)?.push(f.id);
  return porRuta;
}

const ventana = (inicio: Date | null, fin: Date | null): Ventana | null => (inicio && fin ? { inicio, fin } : null);
/** Los pedidos anteriores a la ventana de entrega la tienen en null; los anteriores a las ventanas, ninguna. */
function ventanasGuardadas(p: { ventanaInicio: Date | null; ventanaFin: Date | null; entregaInicio: Date | null; entregaFin: Date | null }): Ventanas | null {
  const recogida = ventana(p.ventanaInicio, p.ventanaFin);
  return recogida && { recogida, entrega: ventana(p.entregaInicio, p.entregaFin) };
}

export async function datosRuteo(ids: number[]): Promise<DatosRuteoPedido[]> {
  const filas = await prisma.pedido.findMany({
    where: { id: { in: ids } },
    include: { creadoPor: { select: { empresaId: true } } },
    orderBy: { id: "asc" },
  });
  return filas.map((p) => ({
    id: p.id,
    empresaId: p.creadoPor.empresaId,
    origen: { ...coordenada({ id: p.id, lat: p.origenLat, lng: p.origenLng }), direccion: p.origenDireccion, provincia: p.origenProvincia },
    destino: { ...coordenada({ id: p.id, lat: p.destinoLat, lng: p.destinoLng }), direccion: p.destinoDireccion, provincia: p.destinoProvincia },
    pesoKg: p.pesoKg.toNumber(),
    volumenM3: p.volumenM3.toNumber(),
    fechaRecogida: p.fechaRecogida,
    ventanas: ventanasGuardadas(p),
  }));
}

/** Suma de los precios cotizados de los pedidos de cada ruta: el subtotal de sus facturas al cerrar. */
export async function preciosDeRutas(rutaIds: number[]): Promise<Map<number, number>> {
  const filas = await prisma.pedido.groupBy({ by: ["rutaId"], where: { rutaId: { in: rutaIds } }, _sum: { precioCotizado: true } });
  return new Map(filas.map((f) => [f.rutaId!, f._sum.precioCotizado?.toNumber() ?? 0]));
}

export type ResumenPedido = { precioCotizado: number; precioIndividual: number; tonKm: number; participacion: number };

type CargaFila = { pesoKg: Prisma.Decimal; volumenM3: Prisma.Decimal; distanciaCompartidaKm: Prisma.Decimal | null };
const kgDe = (p: CargaFila) => pesoCobrable({ pesoKg: p.pesoKg.toNumber(), volumenM3: p.volumenM3.toNumber() });
const tonKmDe = (p: CargaFila) => (kgDe(p) / 1000) * (p.distanciaCompartidaKm?.toNumber() ?? 0);

/** Precios, ton-km cobrables y participación (ton-km ÷ Σ ton-km de la ruta; si Σ = 0, por peso cobrable, como `cotizar`). */
export async function resumenesDePedidos(ids: number[]): Promise<Map<number, ResumenPedido>> {
  const propios = await prisma.pedido.findMany({ where: { id: { in: ids } } });
  const rutaIds = [...new Set(propios.flatMap((p) => (p.rutaId === null ? [] : [p.rutaId])))];
  const deRutas = await prisma.pedido.findMany({
    where: { rutaId: { in: rutaIds } },
    select: { rutaId: true, pesoKg: true, volumenM3: true, distanciaCompartidaKm: true },
  });
  const totales = new Map<number, { tonKm: number; kg: number }>();
  for (const p of deRutas) {
    const t = totales.get(p.rutaId!) ?? { tonKm: 0, kg: 0 };
    totales.set(p.rutaId!, { tonKm: t.tonKm + tonKmDe(p), kg: t.kg + kgDe(p) });
  }
  return new Map(propios.map((p) => {
    const t = p.rutaId === null ? undefined : totales.get(p.rutaId);
    const tonKm = p.rutaId === null ? 0 : tonKmDe(p);
    const participacion = !t ? 0 : t.tonKm > 0 ? tonKm / t.tonKm : kgDe(p) / t.kg;
    return [p.id, { precioCotizado: p.precioCotizado?.toNumber() ?? 0, precioIndividual: p.precioIndividual?.toNumber() ?? 0, tonKm, participacion }];
  }));
}

type Contacto = { empresa: string; sucursal: string | null; nombre: string; telefono: string };
export type ContactoPedido = { estado: EstadoPedido; empresaId: number; bultos: number; recogida: Contacto; entrega: Contacto };

/** Estado, bultos y a quién llamar en cada parada: en la recogida, la sucursal y su encargado (o quien creó el pedido); en la entrega,
 * quien recibe (los pedidos anteriores a ese dato usan el contacto de recogida). */
export async function contactosDePedidos(ids: number[]): Promise<Map<number, ContactoPedido>> {
  const filas = await prisma.pedido.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, estado: true, bultos: true, destinatarioNombre: true, destinatarioTelefono: true,
      creadoPor: {
        select: {
          nombre: true, telefono: true, empresaId: true, empresa: { select: { nombre: true } },
          sucursal: { select: { nombre: true, encargado: { select: { nombre: true, telefono: true } } } },
        },
      },
    },
  });
  return new Map(filas.map(({ id, estado, bultos, destinatarioNombre, destinatarioTelefono, creadoPor: c }) => {
    const quien = c.sucursal?.encargado ?? c; // el encargado de la sucursal, si tiene; si no, quien creó el pedido
    const recogida = { empresa: c.empresa.nombre, sucursal: c.sucursal?.nombre ?? "", nombre: quien.nombre, telefono: quien.telefono ?? "" };
    const entrega = destinatarioNombre && destinatarioTelefono
      ? { empresa: c.empresa.nombre, sucursal: null, nombre: destinatarioNombre, telefono: destinatarioTelefono } : recogida;
    return [id, { estado: estado as EstadoPedido, empresaId: c.empresaId, bultos, recogida, entrega }];
  }));
}

export type PedidoPorNotificar = {
  id: number;
  rutaId: number;
  emailCreador: string;
  nombreEmpresa: string;
  origenDireccion: string;
  codigoEntrega: string;
  fechaRecogida: Date;
  destinatario: { nombre: string; correo: string } | null;
};

const incluirCreador = { creadoPor: { select: { correo: true, empresa: { select: { nombre: true } } } } } as const;
type FilaNotificar = Prisma.PedidoGetPayload<{ include: typeof incluirCreador }>;

const aNotificar = (p: FilaNotificar): PedidoPorNotificar => ({
  id: p.id,
  rutaId: p.rutaId!,
  emailCreador: p.creadoPor.correo,
  nombreEmpresa: p.creadoPor.empresa.nombre,
  origenDireccion: p.origenDireccion,
  codigoEntrega: codigoEntrega(p.id, p.versionCodigo),
  fechaRecogida: p.fechaRecogida,
  destinatario: p.destinatarioNombre && p.destinatarioCorreo ? { nombre: p.destinatarioNombre, correo: p.destinatarioCorreo } : null,
});

/** Pedidos PROGRAMADOS con recogida ≤ `hasta` que aún no tienen su recordatorio (una sola consulta). */
export async function pendientesDeNotificar(hasta: Date): Promise<PedidoPorNotificar[]> {
  const filas = await prisma.pedido.findMany({
    where: {
      estado: EstadoPedido.PROGRAMADO,
      fechaRecogida: { lte: hasta },
      rutaId: { not: null },
      notificaciones: { none: { tipo: "RECORDATORIO_RECOGIDA" } },
      ...creadorActivo,
    },
    include: incluirCreador,
    orderBy: { id: "asc" },
  });
  return filas.map(aNotificar);
}

/** El pedido si ya recibió su recordatorio (y con él su destinatario, el aviso); si no, null. */
export async function yaNotificado(id: number): Promise<PedidoPorNotificar | null> {
  const p = await prisma.pedido.findFirst({
    where: { id, rutaId: { not: null }, notificaciones: { some: { tipo: "RECORDATORIO_RECOGIDA" } } }, include: incluirCreador,
  });
  return p && aNotificar(p);
}
