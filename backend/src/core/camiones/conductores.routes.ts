import { Router } from "express";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { diaLocal } from "../../lib/fechas.js";
import { aEstadoOperativo } from "../../ruteo/progreso.js";
import { EstadoRuta } from "../estados.js";
import { promediosPorConductor } from "../calificaciones/calificaciones.service.js";

export const conductoresRouter = Router();

// rutaActual: la de hoy o, si no hay, la próxima; las COMPLETADA no cuentan.
conductoresRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const transportistaId = req.usuario.transportistaId ?? -1;
  const promedios = await promediosPorConductor(transportistaId);
  const filas = await prisma.conductor.findMany({
    where: { transportistaId },
    orderBy: { id: "asc" },
    include: {
      usuario: { select: { correo: true, telefono: true } },
      rutas: { where: { estado: { notIn: [EstadoRuta.COMPLETADA, EstadoRuta.CANCELADA] }, fechaSalida: { gte: diaLocal(new Date()).gte } }, orderBy: { fechaSalida: "asc" }, take: 1 },
    },
  });
  res.json(
    filas.map(({ id, nombre, cedula, licencia, usuario, rutas: [r] }) => ({
      id, nombre, cedula, licencia,
      usuario: usuario ? { email: usuario.correo, telefono: usuario.telefono } : null,
      rutaActual: r ? { id: r.id, placa: r.camionPlaca, fechaSalida: r.fechaSalida, estadoOperativo: aEstadoOperativo(r.estado as EstadoRuta) } : null,
      calificacion: promedios.get(id) ?? null,
    })),
  );
});
