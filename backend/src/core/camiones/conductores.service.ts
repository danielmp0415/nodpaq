import { prisma } from "../../db.js";

export type ConductorRuta = { nombre: string; telefono: string | null };

/** Nombre y teléfono (de su usuario, si tiene) de cada conductor. */
export async function conductoresPorId(ids: number[]): Promise<Map<number, ConductorRuta>> {
  const filas = await prisma.conductor.findMany({ where: { id: { in: ids } }, include: { usuario: { select: { telefono: true } } } });
  return new Map(filas.map((c) => [c.id, { nombre: c.nombre, telefono: c.usuario?.telefono ?? null }]));
}

export async function conductorDelTransportista(conductorId: number, transportistaId: number): Promise<boolean> {
  return (await prisma.conductor.count({ where: { id: conductorId, transportistaId } })) > 0;
}
