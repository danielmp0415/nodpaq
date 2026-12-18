import type { Indisponibilidad, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { aHoraLocal, esquemaFecha, fechaLocal, formatearFecha, parsearFecha } from "../../lib/fechas.js";
import { serializar } from "../../lib/serializar.js";
import { pad4 } from "../../notificaciones/notificaciones.service.js";
import { EstadoRuta } from "../estados.js";

// RF-05.7: días en que un camión o un conductor no recibe rutas. hasta null = hasta nuevo aviso.
export const esquemaIndisponibilidad = z.object({
  placa: z.string().trim().min(1).max(10).optional(),
  conductorId: z.number().int().positive().optional(),
  desde: esquemaFecha,
  hasta: esquemaFecha.optional(),
  motivo: z.string().trim().max(100).optional(),
}).strict()
  .refine((d) => (d.placa === undefined) !== (d.conductorId === undefined), { message: "Indica el camión o el conductor, uno de los dos" })
  .refine((d) => !d.hasta || d.hasta >= d.desde, { message: "La fecha final no puede ser anterior a la inicial", path: ["hasta"] });
export type NuevaIndisponibilidad = z.infer<typeof esquemaIndisponibilidad>;

/** Las indisponibilidades que cubren el día local de `dia` (columnas @db.Date: se comparan con la medianoche UTC de ese día). */
export function fueraDeServicio(dia: Date): Prisma.IndisponibilidadWhereInput {
  const fecha = parsearFecha(fechaLocal(dia));
  return { desde: { lte: fecha }, OR: [{ hasta: null }, { hasta: { gte: fecha } }] };
}

const delTransportista = (transportistaId: number): Prisma.IndisponibilidadWhereInput =>
  ({ OR: [{ camion: { transportistaId } }, { conductor: { transportistaId } }] });

const aDTO = (i: Indisponibilidad) => ({
  id: i.id, placa: i.placa, conductorId: i.conductorId, desde: formatearFecha(i.desde), hasta: i.hasta && formatearFecha(i.hasta), motivo: i.motivo,
});

async function exigirPropio(transportistaId: number, d: NuevaIndisponibilidad): Promise<void> {
  const propio = d.placa !== undefined
    ? await prisma.camion.count({ where: { placa: d.placa, transportistaId } })
    : await prisma.conductor.count({ where: { id: d.conductorId, transportistaId } });
  if (propio === 0) throw new AppError(404, d.placa !== undefined ? "Camión no encontrado" : "Conductor no encontrado");
}

/** Una ruta sin completar del camión o del conductor en esas fechas impide marcarlas: primero hay que reasignarla. */
async function exigirSinRutas(d: NuevaIndisponibilidad): Promise<void> {
  const desde = aHoraLocal(parsearFecha(d.desde), 0);
  const hasta = d.hasta ? aHoraLocal(parsearFecha(d.hasta), 24) : undefined;
  const ruta = await prisma.ruta.findFirst({
    where: {
      ...(d.placa !== undefined ? { camionPlaca: d.placa } : { conductorId: d.conductorId }),
      estado: { notIn: [EstadoRuta.CANCELADA, EstadoRuta.COMPLETADA] },
      fechaSalida: { gte: desde, ...(hasta && { lt: hasta }) },
    },
    orderBy: { fechaSalida: "asc" },
  });
  if (ruta) throw new AppError(409, `Tiene la ruta R-${pad4(ruta.id)} en esas fechas: reasígnala antes`);
}

/** Pasa por la cola de las consolidaciones: un pedido a la vez no puede dejar una ruta en un camión recién marcado. */
export async function crearIndisponibilidad(transportistaId: number, d: NuevaIndisponibilidad) {
  await exigirPropio(transportistaId, d);
  return serializar(async () => {
    await exigirSinRutas(d);
    const fila = await prisma.indisponibilidad.create({
      data: { placa: d.placa ?? null, conductorId: d.conductorId ?? null, desde: parsearFecha(d.desde), hasta: d.hasta ? parsearFecha(d.hasta) : null, motivo: d.motivo || null },
    });
    return aDTO(fila);
  });
}

/** Las vigentes y futuras del transportista. */
export async function listarIndisponibilidades(transportistaId: number, hoy = new Date()) {
  const filas = await prisma.indisponibilidad.findMany({
    where: { AND: [delTransportista(transportistaId), { OR: [{ hasta: null }, { hasta: { gte: parsearFecha(fechaLocal(hoy)) } }] }] },
    orderBy: [{ desde: "asc" }, { id: "asc" }],
  });
  return filas.map(aDTO);
}

/** Cuántos camiones y conductores del transportista no reciben rutas hoy (uno con dos registros cuenta una vez). */
export async function noDisponiblesHoy(transportistaId: number, hoy: Date): Promise<{ camiones: number; conductores: number }> {
  const filas = await prisma.indisponibilidad.findMany({ where: { AND: [delTransportista(transportistaId), fueraDeServicio(hoy)] }, select: { placa: true, conductorId: true } });
  const distintos = (valores: unknown[]) => new Set(valores.filter((v) => v !== null)).size;
  return { camiones: distintos(filas.map((f) => f.placa)), conductores: distintos(filas.map((f) => f.conductorId)) };
}

export async function borrarIndisponibilidad(transportistaId: number, id: number): Promise<void> {
  const { count } = await prisma.indisponibilidad.deleteMany({ where: { AND: [{ id }, delTransportista(transportistaId)] } });
  if (count === 0) throw new AppError(404, "No encontrada");
}

export async function conductorFueraDeServicio(conductorId: number, dia: Date): Promise<boolean> {
  return (await prisma.indisponibilidad.count({ where: { conductorId, ...fueraDeServicio(dia) } })) > 0;
}
