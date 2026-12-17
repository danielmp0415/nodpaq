import type { Pedido, Ruta } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { formatearFecha } from "../../lib/fechas.js";
import { serializar } from "../../lib/serializar.js";
import { aplicarPlan, planificar, type PlanInsercion } from "../../ruteo/consolidacion.service.js";
import type { HorarioPedido } from "../../ruteo/horario.js";
import { round2 } from "../../ruteo/pricing.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido, EstadoRuta } from "../estados.js";
import { reavisarDestinatario } from "../../notificaciones/notificaciones.service.js";
import { horasDeRecogida } from "../../ruteo/rutas.consultas.js";
import { registrarError } from "../../lib/registro.js";
import { cargoCancelacion } from "./cancelacion.js";
import { ajustarRuta, prepararRuta } from "./cancelacion.service.js";
import {
  datosPedido, esquemaNuevoPedido, obtenerPedidoVisible, resumenCotizacion, validarPedido, type NuevoPedido, type PedidoDTO,
} from "./pedidos.service.js";

/** Lo que se cambia; lo que no viene se conserva. `horario: {}` quita los horarios. */
export const esquemaEdicion = esquemaNuevoPedido.partial();
export type CambiosPedido = ReturnType<typeof esquemaEdicion.parse>;

/** Con la ruta cerrada solo se cambia esto: no mueve paradas ni precios. */
const SIN_RUTEO = new Set(["destinatario", "descripcion"]);
const cambiaRuteo = (c: CambiosPedido) => Object.entries(c).some(([k, v]) => v !== undefined && !SIN_RUTEO.has(k));

type Actual = Pedido & { ruta: Ruta | null };

const dos = (n: number) => String(n).padStart(2, "0");
const hhmm = (d: Date | null) => (d ? `${dos(d.getHours())}:${dos(d.getMinutes())}` : undefined);

/** Las ventanas guardadas como horas: se vuelven a aplicar en la fecha (quizá nueva) del pedido. */
const horarioGuardado = (p: Pedido): HorarioPedido => ({
  recogidaDesde: hhmm(p.ventanaInicio), recogidaHasta: hhmm(p.ventanaFin), entregaDesde: hhmm(p.entregaInicio), entregaHasta: hhmm(p.entregaFin),
});

const destinatarioGuardado = (p: Pedido) => (p.destinatarioNombre && p.destinatarioTelefono
  ? { nombre: p.destinatarioNombre, telefono: p.destinatarioTelefono, ...(p.destinatarioCorreo && { correo: p.destinatarioCorreo }) }
  : undefined);

/** El pedido como si se volviera a crear: lo guardado con los cambios encima. */
function entrada(p: Pedido, cambios: CambiosPedido): NuevoPedido {
  const actual = {
    origen: { direccion: p.origenDireccion, provincia: p.origenProvincia, lat: Number(p.origenLat), lng: Number(p.origenLng) },
    destino: { direccion: p.destinoDireccion, provincia: p.destinoProvincia, lat: Number(p.destinoLat), lng: Number(p.destinoLng) },
    volumenM3: p.volumenM3.toNumber(), pesoKg: p.pesoKg.toNumber(), bultos: p.bultos, fechaRecogida: formatearFecha(p.fechaRecogida),
    descripcion: p.descripcionCarga ?? undefined, horario: horarioGuardado(p), destinatario: destinatarioGuardado(p),
  };
  const r = esquemaNuevoPedido.safeParse({ ...actual, ...definidos(cambios) });
  if (!r.success) throw new AppError(400, r.error.issues[0]?.message ?? "Datos inválidos");
  return r.data;
}
const definidos = (c: CambiosPedido) => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined));

async function leer(id: number): Promise<Actual> {
  return prisma.pedido.findUniqueOrThrow({ where: { id }, include: { ruta: true } });
}

/** 409 si con su estado no se puede hacer ese cambio. */
function revisarEstado(p: Actual, ruteo: boolean): void {
  const abierta = p.estado === EstadoPedido.ASIGNADO && p.ruta?.estado === EstadoRuta.ABIERTA;
  if (ruteo && abierta) return;
  if (ruteo && p.estado === EstadoPedido.PROGRAMADO) throw new AppError(409, "La ruta ya cerró: solo se pueden cambiar quién recibe y la descripción");
  if (!ruteo && (abierta || p.estado === EstadoPedido.PROGRAMADO)) return;
  throw new AppError(409, "El pedido ya no se puede editar");
}

type PlanEdicion = { input: NuevoPedido; fechaRecogida: Date; plan: PlanInsercion };

const BAJA_CARGO = "Con cargo por cancelar no se puede cambiar el pedido de forma que lo baje: ni otra fecha u hora más tarde, ni menos carga";

/** Mientras cancelar cobra, editar no puede servir para bajar ese cargo: ni recoger más tarde (baja el porcentaje)
 * ni llevar menos carga (baja el precio). Se revisa sobre el plan resultante, no sobre un campo. */
async function cobraCancelar(p: Actual, ahora: Date): Promise<{ cobra: boolean; recogida: Date | null }> {
  const horas = (await horasDeRecogida([p.id])).get(p.id);
  const situacion = { estado: p.estado, precio: p.precioCotizado?.toNumber() ?? 0, fechaRecogida: p.fechaRecogida, rutaIniciada: false, recogida: horas };
  return { cobra: (cargoCancelacion(situacion, ahora)?.porcentaje ?? 0) > 0, recogida: horas?.estimada ?? p.ventanaInicio };
}

const menosCarga = (p: Pedido, input: NuevoPedido) => input.pesoKg < p.pesoKg.toNumber() || input.volumenM3 < p.volumenM3.toNumber();

async function revisarCargo(p: Actual, { input, plan }: PlanEdicion, ahora: Date): Promise<void> {
  const { cobra, recogida } = await cobraCancelar(p, ahora);
  const masTarde = recogida !== null && plan.horaRecogida > recogida;
  if (cobra && (masTarde || menosCarga(p, input))) throw new AppError(409, BAJA_CARGO);
}

/** Si cambia quién recibe, el enlace de seguimiento del anterior deja de servir. */
function otroDestinatario(p: Pedido, cambios: CambiosPedido): boolean {
  const d = cambios.destinatario;
  return !!d && (d.nombre !== p.destinatarioNombre || d.telefono !== p.destinatarioTelefono || (d.correo ?? null) !== p.destinatarioCorreo);
}
/** El enlace de seguimiento y el código de entrega que conocía el anterior dejan de servir. */
const revocar = (p: Pedido, cambios: CambiosPedido) =>
  (otroDestinatario(p, cambios) ? { seguimientoHash: null, versionCodigo: { increment: 1 } } : {});

async function planDeEdicion(p: Actual, cambios: CambiosPedido, ahora: Date): Promise<PlanEdicion> {
  const input = entrada(p, cambios);
  const { fechaRecogida, ventanas } = validarPedido(input, ahora);
  const { origen, destino, pesoKg, volumenM3 } = input;
  return { input, fechaRecogida, plan: await planificar({ origen, destino, pesoKg, volumenM3, fechaRecogida, ventanas, excluir: p.id }) };
}

type Edicion = { id: number; cambios: CambiosPedido };

/** Vista previa de la edición sin guardar nada (mismo formato que POST /pedidos/cotizacion). */
export async function cotizarEdicion(u: UsuarioSesion, { id, cambios }: Edicion, ahora = new Date()) {
  await obtenerPedidoVisible(u, id);
  const p = await leer(id);
  revisarEstado(p, true);
  const edicion = await planDeEdicion(p, cambios, ahora);
  await revisarCargo(p, edicion, ahora);
  return resumenCotizacion(edicion.plan);
}

/** Pedido, ruta vieja y ruta nueva en una transacción; 409 si la ruta cerró o el pedido cambió mientras tanto. */
async function replanificar(p: Actual, cambios: CambiosPedido, ahora: Date): Promise<void> {
  const edicion = await planDeEdicion(p, cambios, ahora);
  await revisarCargo(p, edicion, ahora);
  const { input, fechaRecogida, plan } = edicion;
  const vieja = p.ruta && plan.rutaId !== p.ruta.id ? await prepararRuta(p.ruta, p.id) : null;
  const datos = { ...datosPedido(p.creadoPorId, input, fechaRecogida), ...revocar(p, cambios) };
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.pedido.updateMany({ where: { id: p.id, estado: EstadoPedido.ASIGNADO, rutaId: p.rutaId }, data: datos });
    if (count !== 1) throw new AppError(409, "La ruta ya cerró: solo se pueden cambiar quién recibe y la descripción");
    await tx.paradaRuta.deleteMany({ where: { pedidoId: p.id } });
    if (vieja) await ajustarRuta(tx, vieja, ahora);
    const { rutaId, precioCotizado } = await aplicarPlan(tx, plan, p.id);
    const { precioIndividual, distanciaPedidoKm } = plan.cotizacion;
    await tx.pedido.update({
      where: { id: p.id },
      data: {
        rutaId, precioCotizado, precioIndividual, distanciaCompartidaKm: round2(distanciaPedidoKm),
        ventanaInicio: plan.ventanas.recogida.inicio, ventanaFin: plan.ventanas.recogida.fin,
        entregaInicio: plan.ventanas.entrega?.inicio ?? null, entregaFin: plan.ventanas.entrega?.fin ?? null,
      },
    });
  });
}

async function guardarDatos(p: Actual, cambios: CambiosPedido): Promise<void> {
  const d = cambios.destinatario;
  const data = {
    ...(cambios.descripcion !== undefined && { descripcionCarga: cambios.descripcion || null }),
    ...(d && { destinatarioNombre: d.nombre, destinatarioTelefono: d.telefono, destinatarioCorreo: d.correo ?? null }),
    ...revocar(p, cambios),
  };
  const { count } = await prisma.pedido.updateMany({ where: { id: p.id, estado: { in: [EstadoPedido.ASIGNADO, EstadoPedido.PROGRAMADO] } }, data });
  if (count !== 1) throw new AppError(409, "El pedido ya no se puede editar");
}

/** RF-02.10: con la ruta abierta se cambia todo y se vuelve a planificar como si fuera nuevo; cerrada, solo quién
 * recibe y la descripción. Editar no cobra cargo. */
export async function editarPedido(u: UsuarioSesion, { id, cambios }: Edicion, ahora = new Date()): Promise<PedidoDTO> {
  await obtenerPedidoVisible(u, id);
  const ruteo = cambiaRuteo(cambios);
  const reavisar = await serializar(async () => {
    const p = await leer(id);
    revisarEstado(p, ruteo);
    await (ruteo ? replanificar(p, cambios, ahora) : guardarDatos(p, cambios));
    return otroDestinatario(p, cambios);
  });
  if (reavisar) await reavisarDestinatario(id).catch((e: unknown) => registrarError(`No se pudo avisar al nuevo destinatario del pedido ${id}:`, e));
  return obtenerPedidoVisible(u, id);
}
