import { Router } from "express";
import type { Prisma, Sucursal } from "@prisma/client";
import { z } from "zod";
import { idParam, texto } from "../../http/validacion.js";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { AppError } from "../../http/errores.js";
import { EstadoSucursal } from "../estados.js";
import { inicioDeMes } from "../../lib/fechas.js";
import { cambiarEstadoSucursal, exigirEncargado } from "./sucursales.service.js";
import { documentar } from "../../http/docs.js";

export const sucursalesRouter = Router();

const nueva = z.object({
  nombre: texto(100), provincia: texto(80), municipio: texto(80).optional(), direccion: texto(200),
  lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(),
}).strict();

type Fila = Sucursal & { _count: { usuarios: number }; encargado: { id: number; nombre: string; telefono: string | null } | null };
const cambios = nueva.partial().extend({ encargadoId: z.number().int().positive().nullable().optional() }).strict();
const estadoSucursal = z.object({ activa: z.boolean() }).strict();
const num = (d: { toNumber(): number } | null) => (d ? d.toNumber() : null);

async function dto(s: Fila) {
  const pedidosMes = await prisma.pedido.count({ where: { creadoEn: { gte: inicioDeMes(new Date()) }, creadoPor: { sucursalId: s.id } } });
  return {
    id: s.id, nombre: s.nombre, provincia: s.provincia, municipio: s.municipio, direccion: s.direccion,
    lat: num(s.lat), lng: num(s.lng), esPrincipal: s.esPrincipal, estado: s.estado, usuarios: s._count.usuarios, pedidosMes, encargado: s.encargado,
  };
}

const incluir = { _count: { select: { usuarios: true } }, encargado: { select: { id: true, nombre: true, telefono: true } } };

// shortcut: unicidad comprobada en código, no con índice; dos altas simultáneas con el mismo nombre podrían colarse.
async function exigirNombreLibre(empresaId: number, nombre: string, exceptoId?: number): Promise<void> {
  const literal = nombre.replace(/[\\%_]/g, "\\$&"); // "insensitive" compara con ILIKE: sin escapar serían comodines
  const repetida = await prisma.sucursal.findFirst({
    where: { empresaId, nombre: { equals: literal, mode: "insensitive" }, ...(exceptoId ? { id: { not: exceptoId } } : {}) },
  });
  if (repetida) throw new AppError(409, "Ya existe una sucursal con ese nombre");
}

export async function listarSucursales(where: Prisma.SucursalWhereInput) {
  const filas = await prisma.sucursal.findMany({ where, include: incluir, orderBy: { id: "asc" } });
  return Promise.all(filas.map(dto));
}

sucursalesRouter.get("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  const { rol, clienteId, sucursalId } = req.usuario;
  res.json(await listarSucursales(rol === "CLIENTE" ? { id: sucursalId ?? -1 } : { empresaId: clienteId ?? -1 }));
});

sucursalesRouter.post("/", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  const empresaId = req.usuario.clienteId ?? -1;
  const datos = nueva.parse(req.body);
  await exigirNombreLibre(empresaId, datos.nombre);
  const fila = await prisma.sucursal.create({ data: { ...datos, empresaId, esPrincipal: false, estado: EstadoSucursal.ACTIVA }, include: incluir });
  res.status(201).json(await dto(fila));
});

sucursalesRouter.patch("/:id", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  const empresaId = req.usuario.clienteId ?? -1;
  const id = idParam(req.params.id);
  const datos = cambios.parse(req.body);
  const actual = await prisma.sucursal.findFirst({ where: { id, empresaId } });
  if (!actual) throw new AppError(404, "Sucursal no encontrada");
  if (datos.nombre) await exigirNombreLibre(empresaId, datos.nombre, id);
  if (datos.encargadoId !== undefined) await exigirEncargado(id, datos.encargadoId);
  res.json(await dto(await prisma.sucursal.update({ where: { id }, data: datos, include: incluir })));
});

sucursalesRouter.patch("/:id/estado", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  const alcance = { empresaId: req.usuario.clienteId ?? -1, id: idParam(req.params.id) };
  await cambiarEstadoSucursal(alcance, estadoSucursal.parse(req.body).activa);
  res.json(await dto(await prisma.sucursal.findUniqueOrThrow({ where: { id: alcance.id }, include: incluir })));
});

documentar(sucursalesRouter, {
  "POST /": nueva,
  "PATCH /:id": cambios,
  "PATCH /:id/estado": estadoSucursal,
});
