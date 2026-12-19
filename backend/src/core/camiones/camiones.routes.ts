import { Router } from "express";
import { Prisma, type Camion } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { AppError } from "../../http/errores.js";
import { sinNulo } from "../../http/validacion.js";
import { EstadoRuta } from "../estados.js";
import { documentar } from "../../http/docs.js";
import { esquemaFecha, formatearFecha, parsearFecha } from "../../lib/fechas.js";
import { estadoDocumento } from "./vencimientos.js";

export const camionesRouter = Router();
camionesRouter.use(requireAuth("ADMIN_TRANSPORTISTA"));

const placa = z.string().transform((s) => s.replace(/\s/g, "").toUpperCase()).pipe(z.string().min(1).max(10).refine(sinNulo));
// Decimal(10,2): mínimo 0.01 (si no, se redondea a 0) y menor que 10^8.
const medida = z.number().min(0.01).lt(100_000_000);
const modelo = z.enum(["carga", "trailer"]);
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/).transform((s) => s.toUpperCase());
// Opcional: el registro público no la pide; sin ella el panel avisa.
const vencimientoPoliza = esquemaFecha.transform(parsearFecha).optional();
const nuevo = z
  .object({ placa, capacidadVolumenM3: medida, capacidadPesoKg: medida, costoPorKm: medida, modelo: modelo.optional(), color: color.optional(), vencimientoPoliza })
  .strict();
const cambios = nuevo.omit({ placa: true }).partial().strict();

export const camionDTO = (c: Camion) => ({
  placa: c.placa,
  capacidadVolumenM3: c.capacidadVolumenM3.toNumber(),
  capacidadPesoKg: c.capacidadPesoKg.toNumber(),
  costoPorKm: c.costoPorKm.toNumber(),
  modelo: c.modelo,
  color: c.color,
  vencimientoPoliza: c.vencimientoPoliza && formatearFecha(c.vencimientoPoliza),
  estadoPoliza: estadoDocumento(c.vencimientoPoliza),
});

camionesRouter.post("/", async (req, res) => {
  const datos = nuevo.parse(req.body);
  try {
    const c = await prisma.camion.create({ data: { ...datos, transportistaId: req.usuario.transportistaId ?? -1 } });
    res.status(201).json(camionDTO(c));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError(409, "La placa ya está registrada");
    throw e;
  }
});

camionesRouter.get("/", async (req, res) => {
  const filas = await prisma.camion.findMany({ where: { transportistaId: req.usuario.transportistaId ?? -1 }, orderBy: { placa: "asc" } });
  res.json(filas.map(camionDTO));
});

const pendiente = (clave: string) => ({ camionPlaca: clave, estado: { notIn: [EstadoRuta.COMPLETADA, EstadoRuta.CANCELADA] } });

/**
 * 404 si el camión no es del transportista. 409 si cambia el costo por km con una ruta pendiente
 * (se recotizarían pedidos ya cotizados de otras empresas) o si la nueva capacidad queda por debajo
 * de la carga de una ruta pendiente. Todo en una transacción.
 */
async function actualizarCamion(clave: string, transportistaId: number, datos: z.infer<typeof cambios>): Promise<Camion> {
  return prisma.$transaction(async (tx) => {
    const actual = await tx.camion.findFirst({ where: { placa: clave, transportistaId }, select: { costoPorKm: true } });
    if (!actual) throw new AppError(404, "Camión no encontrado");
    // El formulario reenvía el costo aunque no cambie: solo cuenta si cambia el valor guardado (2 decimales).
    const cambiaCosto = datos.costoPorKm !== undefined && !actual.costoPorKm.equals(new Prisma.Decimal(datos.costoPorKm).toDecimalPlaces(2));
    if (cambiaCosto && (await tx.ruta.findFirst({ where: pendiente(clave), select: { id: true } })))
      throw new AppError(409, "No se puede cambiar el costo por km mientras el camión tenga rutas pendientes");
    const excedidas = [
      ...(datos.capacidadPesoKg === undefined ? [] : [{ pesoOcupadoKg: { gt: datos.capacidadPesoKg } }]),
      ...(datos.capacidadVolumenM3 === undefined ? [] : [{ volumenOcupadoM3: { gt: datos.capacidadVolumenM3 } }]),
    ];
    const ruta = excedidas.length === 0 ? null : await tx.ruta.findFirst({ where: { ...pendiente(clave), OR: excedidas } });
    if (ruta) throw new AppError(409, "La capacidad es menor que la carga de una ruta pendiente de este camión");
    return tx.camion.update({ where: { placa: clave }, data: datos });
  });
}

camionesRouter.patch("/:placa", async (req, res) => {
  const datos = cambios.parse(req.body);
  const clave = placa.parse(req.params.placa);
  res.json(camionDTO(await actualizarCamion(clave, req.usuario.transportistaId ?? -1, datos)));
});

documentar(camionesRouter, {
  "POST /": nuevo,
  "PATCH /:placa": cambios,
});
