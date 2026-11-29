import { Router } from "express";
import { Prisma, type Camion } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { AppError } from "../../http/errores.js";
import { EstadoRuta } from "../estados.js";

export const camionesRouter = Router();
camionesRouter.use(requireAuth("ADMIN_TRANSPORTISTA"));

const placa = z.string().transform((s) => s.replace(/\s/g, "").toUpperCase()).pipe(z.string().min(1).max(10));
// Decimal(10,2): mínimo 0.01 (si no, se redondea a 0) y menor que 10^8.
const medida = z.number().min(0.01).lt(100_000_000);
const nuevo = z.object({ placa, capacidadVolumenM3: medida, capacidadPesoKg: medida, costoPorKm: medida }).strict();
const cambios = nuevo.omit({ placa: true }).partial().strict();

const dto = (c: Camion) => ({
  placa: c.placa,
  capacidadVolumenM3: c.capacidadVolumenM3.toNumber(),
  capacidadPesoKg: c.capacidadPesoKg.toNumber(),
  costoPorKm: c.costoPorKm.toNumber(),
});

camionesRouter.post("/", async (req, res) => {
  const datos = nuevo.parse(req.body);
  try {
    const c = await prisma.camion.create({ data: { ...datos, transportistaId: req.usuario.transportistaId ?? -1 } });
    res.status(201).json(dto(c));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError(409, "La placa ya está registrada");
    throw e;
  }
});

camionesRouter.get("/", async (req, res) => {
  const filas = await prisma.camion.findMany({ where: { transportistaId: req.usuario.transportistaId ?? -1 }, orderBy: { placa: "asc" } });
  res.json(filas.map(dto));
});

/** 404 si el camión no es del transportista; 409 si la nueva capacidad queda por debajo de la carga de una ruta no completada. Todo en una transacción. */
async function actualizarCamion(clave: string, transportistaId: number, datos: z.infer<typeof cambios>): Promise<Camion> {
  return prisma.$transaction(async (tx) => {
    if (!(await tx.camion.findFirst({ where: { placa: clave, transportistaId }, select: { placa: true } }))) throw new AppError(404, "Camión no encontrado");
    const excedidas = [
      ...(datos.capacidadPesoKg === undefined ? [] : [{ pesoOcupadoKg: { gt: datos.capacidadPesoKg } }]),
      ...(datos.capacidadVolumenM3 === undefined ? [] : [{ volumenOcupadoM3: { gt: datos.capacidadVolumenM3 } }]),
    ];
    const ruta = excedidas.length === 0 ? null : await tx.ruta.findFirst({ where: { camionPlaca: clave, estado: { notIn: [EstadoRuta.COMPLETADA, EstadoRuta.CANCELADA] }, OR: excedidas } });
    if (ruta) throw new AppError(409, "La capacidad es menor que la carga de una ruta pendiente de este camión");
    return tx.camion.update({ where: { placa: clave }, data: datos });
  });
}

camionesRouter.patch("/:placa", async (req, res) => {
  const datos = cambios.parse(req.body);
  const clave = placa.parse(req.params.placa);
  res.json(dto(await actualizarCamion(clave, req.usuario.transportistaId ?? -1, datos)));
});
