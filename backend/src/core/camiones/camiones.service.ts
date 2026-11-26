import type { Camion } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { diaLocal } from "../../lib/fechas.js";
import { EstadoTransportista } from "../estados.js";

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

// El conductor libre de menor id del transportista ese día, si el camión también está libre.
async function conductorLibre(c: Camion, dia: { gte: Date; lt: Date }): Promise<number | null> {
  if ((await prisma.ruta.count({ where: { camionPlaca: c.placa, fechaSalida: dia } })) > 0) return null;
  const libre = await prisma.conductor.findFirst({
    where: { transportistaId: c.transportistaId, rutas: { none: { fechaSalida: dia } } },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  return libre?.id ?? null;
}

export async function buscarCamionDisponible({ carga, excluirPlacas, fecha }: Busqueda): Promise<{ camion: CamionRuteo; conductorId: number } | null> {
  const camiones = await prisma.camion.findMany({
    where: {
      placa: { notIn: excluirPlacas },
      capacidadPesoKg: { gte: carga.pesoKg },
      capacidadVolumenM3: { gte: carga.volumenM3 },
      transportista: { estado: EstadoTransportista.APROBADO },
    },
    orderBy: [{ capacidadPesoKg: "desc" }, { capacidadVolumenM3: "desc" }, { placa: "asc" }],
  });
  const dia = diaLocal(fecha);
  for (const c of camiones) {
    const conductorId = await conductorLibre(c, dia);
    if (conductorId !== null) return { camion: aRuteo(c), conductorId };
  }
  return null;
}
