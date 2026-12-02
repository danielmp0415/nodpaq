import type { Camion } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { diaLocal } from "../../lib/fechas.js";
import { EstadoTransportista, rutaVigente } from "../estados.js";
import { conductorHabilitado } from "./conductores.service.js";

export type CamionRuteo = {
  placa: string;
  transportistaId: number;
  capacidadVolumenM3: number;
  capacidadPesoKg: number;
  costoPorKm: number;
};

export const aRuteo = (c: Camion): CamionRuteo => ({
  placa: c.placa,
  transportistaId: c.transportistaId,
  capacidadVolumenM3: c.capacidadVolumenM3.toNumber(),
  capacidadPesoKg: c.capacidadPesoKg.toNumber(),
  costoPorKm: c.costoPorKm.toNumber(),
});

export async function obtenerCamion(placa: string): Promise<CamionRuteo> {
  const c = await prisma.camion.findUnique({ where: { placa } });
  if (!c) throw new AppError(404, "Camión no encontrado");
  return aRuteo(c);
}

export async function camionesPorPlaca(placas: string[]): Promise<Map<string, CamionRuteo>> {
  const filas = await prisma.camion.findMany({ where: { placa: { in: placas } } });
  return new Map(filas.map((c) => [c.placa, aRuteo(c)]));
}

/** Nombre del transportista dueño de cada camión. */
export async function transportistasDeCamiones(placas: string[]): Promise<Map<string, string>> {
  const filas = await prisma.camion.findMany({ where: { placa: { in: placas } }, select: { placa: true, transportista: { select: { nombre: true } } } });
  return new Map(filas.map((c) => [c.placa, c.transportista.nombre]));
}

type Busqueda = { carga: { pesoKg: number; volumenM3: number }; excluirPlacas: string[]; fecha: Date };

export type CamionDisponible = { camion: CamionRuteo; transportista: string; conductor: { id: number; nombre: string } };

// El conductor libre de menor id del transportista ese día, si el camión también está libre.
async function conductorLibre(c: Camion, dia: { gte: Date; lt: Date }): Promise<{ id: number; nombre: string } | null> {
  if ((await prisma.ruta.count({ where: { camionPlaca: c.placa, fechaSalida: dia, ...rutaVigente } })) > 0) return null;
  return prisma.conductor.findFirst({
    where: { transportistaId: c.transportistaId, rutas: { none: { fechaSalida: dia, ...rutaVigente } }, ...conductorHabilitado },
    orderBy: { id: "asc" },
    select: { id: true, nombre: true },
  });
}

// Por capacidad y aprobación; la disponibilidad del día la decide `disponible`.
function candidatos({ carga, excluirPlacas }: Omit<Busqueda, "fecha">) {
  return prisma.camion.findMany({
    where: {
      placa: { notIn: excluirPlacas },
      capacidadPesoKg: { gte: carga.pesoKg },
      capacidadVolumenM3: { gte: carga.volumenM3 },
      transportista: { estado: EstadoTransportista.APROBADO },
    },
    include: { transportista: { select: { nombre: true } } },
    orderBy: [{ capacidadPesoKg: "desc" }, { capacidadVolumenM3: "desc" }, { placa: "asc" }],
  });
}
type Candidato = Awaited<ReturnType<typeof candidatos>>[number];

async function disponible(c: Candidato, dia: { gte: Date; lt: Date }): Promise<CamionDisponible | null> {
  const conductor = await conductorLibre(c, dia);
  return conductor ? { camion: aRuteo(c), transportista: c.transportista.nombre, conductor } : null;
}

/** Camiones de transportistas aprobados con capacidad para la carga, libres ese día y con un conductor libre (mayor capacidad primero). */
export async function camionesDisponibles(busqueda: Busqueda): Promise<CamionDisponible[]> {
  const dia = diaLocal(busqueda.fecha);
  const todos = await Promise.all((await candidatos(busqueda)).map((c) => disponible(c, dia)));
  return todos.filter((d) => d !== null);
}

/** El primero de `camionesDisponibles`, sin revisar los demás. */
export async function buscarCamionDisponible(busqueda: Busqueda): Promise<{ camion: CamionRuteo; conductorId: number } | null> {
  const dia = diaLocal(busqueda.fecha);
  for (const c of await candidatos(busqueda)) {
    const d = await disponible(c, dia);
    if (d) return { camion: d.camion, conductorId: d.conductor.id };
  }
  return null;
}
