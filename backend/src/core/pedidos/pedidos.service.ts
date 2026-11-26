import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { config } from "../../config.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { codigoEntrega } from "../../lib/codigoEntrega.js";
import { corteDe, formatearFecha, parsearFecha } from "../../lib/fechas.js";
import { serializar } from "../../lib/serializar.js";
import { aplicarPlan, planificar, type Evaluacion } from "../../ruteo/consolidacion.service.js";
import { round2, type Cotizacion } from "../../ruteo/pricing.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { EstadoPedido } from "../estados.js";

const texto = (max: number) => z.string().trim().min(1).max(max);
const punto = z.object({
  direccion: texto(200), provincia: texto(80), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
});
// Decimal(10,2): mínimo 0.01 (si no, se redondea a 0) y menor que 10^8.
const medida = z.number().min(0.01).lt(100_000_000);
// YYYY-MM-DD y fecha real (2027-02-30 no). Un solo refine: zod sigue validando tras fallar un regex.
const fecha = z.string().refine((s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && formatearFecha(parsearFecha(s)) === s, "Fecha inválida");

// Sin .strict(): un `sucursalId` enviado se descarta; la sucursal es siempre la del usuario.
export const esquemaNuevoPedido = z.object({
  origen: punto, destino: punto, volumenM3: medida, pesoKg: medida,
  bultos: z.number().int().min(1).max(32767), fechaRecogida: fecha, descripcion: z.string().trim().max(255).optional(),
});
export type NuevoPedido = z.infer<typeof esquemaNuevoPedido>;

const incluir = { creadoPor: { include: { sucursal: true } } } satisfies Prisma.PedidoInclude;
type Fila = Prisma.PedidoGetPayload<{ include: typeof incluir }>;
const num = (d: Prisma.Decimal | null) => (d ? d.toNumber() : null);

// Precios, ton-km y participación salen de la cotización recién hecha (al consultar se leerán de BD).
function aDTO(p: Fila, c: Cotizacion) {
  const s = p.creadoPor.sucursal;
  return {
    id: p.id, estado: p.estado,
    sucursal: s && { id: s.id, nombre: s.nombre },
    creadoPor: { id: p.creadoPor.id, nombre: p.creadoPor.nombre },
    origen: { direccion: p.origenDireccion, provincia: p.origenProvincia, lat: num(p.origenLat), lng: num(p.origenLng) },
    destino: { direccion: p.destinoDireccion, provincia: p.destinoProvincia, lat: num(p.destinoLat), lng: num(p.destinoLng) },
    volumenM3: p.volumenM3.toNumber(), pesoKg: p.pesoKg.toNumber(), bultos: p.bultos,
    fechaRecogida: formatearFecha(p.fechaRecogida), rutaId: p.rutaId,
    precioCotizado: c.precio, precioIndividual: c.precioIndividual, ahorro: round2(c.precioIndividual - c.precio),
    tonKm: c.tonKm, participacion: c.participacion, horaRecogidaEstimada: null,
    codigoEntrega: codigoEntrega(p.id), recogidoEn: null, entrega: null, creadoEn: p.creadoEn,
  };
}
export type PedidoDTO = ReturnType<typeof aDTO>;

function validarFechaYLugares(input: NuevoPedido, ahora: Date): Date {
  if (input.origen.lat === input.destino.lat && input.origen.lng === input.destino.lng) {
    throw new AppError(422, "Origen y destino no pueden ser iguales");
  }
  const fechaRecogida = parsearFecha(input.fechaRecogida);
  if (ahora >= corteDe(fechaRecogida)) {
    throw new AppError(422, `La fecha de recogida debe ser posterior al corte de las ${config.ruteo.horaCorte}:00 del día anterior`);
  }
  return fechaRecogida;
}

const datosPedido = (creadoPorId: number, input: NuevoPedido, fechaRecogida: Date) => ({
  creadoPorId, estado: EstadoPedido.ASIGNADO,
  origenDireccion: input.origen.direccion, origenProvincia: input.origen.provincia, origenLat: input.origen.lat, origenLng: input.origen.lng,
  destinoDireccion: input.destino.direccion, destinoProvincia: input.destino.provincia, destinoLat: input.destino.lat, destinoLng: input.destino.lng,
  fechaRecogida, fechaEntregaRequerida: fechaRecogida, descripcionCarga: input.descripcion || null,
  pesoKg: input.pesoKg, volumenM3: input.volumenM3, bultos: input.bultos,
});

/** Planifica (lecturas + Google Maps) fuera de la transacción y luego guarda pedido, ruta y paradas juntos. */
export async function crearPedido(u: UsuarioSesion, input: NuevoPedido, ahora = new Date()): Promise<{ pedido: PedidoDTO; evaluacion: Evaluacion }> {
  const fechaRecogida = validarFechaYLugares(input, ahora);
  if (u.sucursalId === null) throw new AppError(409, "El usuario no tiene sucursal");
  return serializar(async () => {
    const { origen, destino, pesoKg, volumenM3 } = input;
    const plan = await planificar({ origen, destino, pesoKg, volumenM3, fechaRecogida });
    const fila = await prisma.$transaction(async (tx) => {
      const { id } = await tx.pedido.create({ data: datosPedido(u.id, input, fechaRecogida) });
      const { rutaId, precioCotizado } = await aplicarPlan(tx, plan, id);
      const { precioIndividual, distanciaPedidoKm } = plan.cotizacion;
      const data = { rutaId, precioCotizado, precioIndividual, distanciaCompartidaKm: round2(distanciaPedidoKm) };
      return tx.pedido.update({ where: { id }, data, include: incluir });
    });
    return { pedido: aDTO(fila, plan.cotizacion), evaluacion: plan.evaluacion };
  });
}
