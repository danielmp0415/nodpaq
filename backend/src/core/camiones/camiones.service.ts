import type { Camion } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { diaLocal } from "../../lib/fechas.js";
import { EstadoTransportista, rutaVigente } from "../estados.js";
import { conductorHabilitado } from "./conductores.service.js";
import { fueraDeServicio } from "./indisponibilidad.service.js";
import { vencidoEl } from "./vencimientos.js";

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

type Dia = { gte: Date; lt: Date };
/** Con una ruta ese día o fuera de servicio (RF-05.7). */
async function camionOcupado(placa: string, dia: Dia): Promise<boolean> {
  const [rutas, fuera] = await Promise.all([
    prisma.ruta.count({ where: { camionPlaca: placa, fechaSalida: dia, ...rutaVigente } }),
    prisma.indisponibilidad.count({ where: { placa, ...fueraDeServicio(dia.gte) } }),
  ]);
  return rutas + fuera > 0;
}

// El conductor libre de menor id del transportista ese día.
function conductorLibre(c: Camion, dia: Dia): Promise<{ id: number; nombre: string } | null> {
  return prisma.conductor.findFirst({
    where: {
      transportistaId: c.transportistaId, rutas: { none: { fechaSalida: dia, ...rutaVigente } },
      indisponibilidades: { none: fueraDeServicio(dia.gte) }, ...conductorHabilitado,
      OR: [{ vencimientoLicencia: null }, { NOT: { vencimientoLicencia: vencidoEl(dia.gte) } }],
    },
    orderBy: { id: "asc" },
    select: { id: true, nombre: true },
  });
}

// Por capacidad, aprobación y seguro vigente ese día (RF-05.9); la disponibilidad del día la decide `disponible`.
function candidatos({ carga, excluirPlacas, fecha }: Busqueda) {
  return prisma.camion.findMany({
    where: {
      placa: { notIn: excluirPlacas },
      capacidadPesoKg: { gte: carga.pesoKg },
      capacidadVolumenM3: { gte: carga.volumenM3 },
      transportista: { estado: EstadoTransportista.APROBADO },
      OR: [{ vencimientoPoliza: null }, { NOT: { vencimientoPoliza: vencidoEl(fecha) } }],
    },
    include: { transportista: { select: { nombre: true } } },
    orderBy: [{ capacidadPesoKg: "desc" }, { capacidadVolumenM3: "desc" }, { placa: "asc" }],
  });
}
type Candidato = Awaited<ReturnType<typeof candidatos>>[number];

async function disponible(c: Candidato, dia: Dia): Promise<CamionDisponible | null> {
  if (await camionOcupado(c.placa, dia)) return null;
  const conductor = await conductorLibre(c, dia);
  return conductor ? { camion: aRuteo(c), transportista: c.transportista.nombre, conductor } : null;
}

/** Camiones de transportistas aprobados con capacidad para la carga, libres ese día y con un conductor libre (mayor capacidad primero). */
export async function camionesDisponibles(busqueda: Busqueda): Promise<CamionDisponible[]> {
  const dia = diaLocal(busqueda.fecha);
  const todos = await Promise.all((await candidatos(busqueda)).map((c) => disponible(c, dia)));
  return todos.filter((d) => d !== null);
}

type Asignacion = { camion: CamionRuteo; conductorId: number };

/** El primero de `camionesDisponibles`, sin revisar los demás. */
export async function buscarCamionDisponible(busqueda: Busqueda): Promise<Asignacion | null> {
  const dia = diaLocal(busqueda.fecha);
  for (const c of await candidatos(busqueda)) {
    const d = await disponible(c, dia);
    if (d) return { camion: d.camion, conductorId: d.conductor.id };
  }
  return null;
}

/** El camión libre ese día de menor costo por km donde cabe la carga, si cuesta menos que el actual. Si es del mismo
 * transportista sigue el conductor de la ruta; si no, hace falta uno libre. */
export async function camionMasBarato(actual: Asignacion, { carga, fecha }: Omit<Busqueda, "excluirPlacas">): Promise<Asignacion | null> {
  const dia = diaLocal(fecha);
  const baratos = (await candidatos({ carga, fecha, excluirPlacas: [actual.camion.placa] }))
    .filter((c) => c.costoPorKm.lt(actual.camion.costoPorKm))
    .sort((a, b) => a.costoPorKm.comparedTo(b.costoPorKm));
  for (const c of baratos) {
    if (await camionOcupado(c.placa, dia)) continue;
    const conductorId = c.transportistaId === actual.camion.transportistaId ? actual.conductorId : (await conductorLibre(c, dia))?.id;
    if (conductorId !== undefined) return { camion: aRuteo(c), conductorId };
  }
  return null;
}
