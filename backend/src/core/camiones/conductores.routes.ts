import { Router } from "express";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { EstadoRuta } from "../estados.js";

export const conductoresRouter = Router();

const estadoOperativo = (estado: string) => (estado === EstadoRuta.ABIERTA ? "EN_CONSOLIDACION" : estado);
const hoy = () => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

// rutaActual: la de hoy o, si no hay, la próxima; las COMPLETADA no cuentan.
conductoresRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const filas = await prisma.conductor.findMany({
    where: { transportistaId: req.usuario.transportistaId ?? -1 },
    orderBy: { id: "asc" },
    include: {
      usuario: { select: { correo: true, telefono: true } },
      rutas: { where: { estado: { not: EstadoRuta.COMPLETADA }, fechaSalida: { gte: hoy() } }, orderBy: { fechaSalida: "asc" }, take: 1 },
    },
  });
  res.json(
    filas.map(({ id, nombre, cedula, licencia, usuario, rutas: [r] }) => ({
      id, nombre, cedula, licencia,
      usuario: usuario ? { email: usuario.correo, telefono: usuario.telefono } : null,
      rutaActual: r ? { id: r.id, placa: r.camionPlaca, fechaSalida: r.fechaSalida, estadoOperativo: estadoOperativo(r.estado) } : null,
    })),
  );
});
