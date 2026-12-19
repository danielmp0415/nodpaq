import { Router } from "express";
import { z } from "zod";
import { digitos, idParam, texto } from "../../http/validacion.js";
import { invitado } from "../usuarios/validacion.js";
import { activarConductor, crearConductor, guardarVencimientoLicencia, reinvitarConductor } from "./conductores.service.js";
import { prisma } from "../../db.js";
import { requireAuth } from "../../http/autenticacion.js";
import { diaLocal, esquemaFecha, formatearFecha, parsearFecha } from "../../lib/fechas.js";
import { estadoDocumento } from "./vencimientos.js";
import { aEstadoOperativo } from "../../ruteo/progreso.js";
import { EstadoRuta, EstadoUsuario } from "../estados.js";
import { promediosPorConductor } from "../calificaciones/calificaciones.service.js";
import { documentar } from "../../http/docs.js";

export const conductoresRouter = Router();

// rutaActual: la de hoy o, si no hay, la próxima; las COMPLETADA no cuentan.
conductoresRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const transportistaId = req.usuario.transportistaId ?? -1;
  const promedios = await promediosPorConductor(transportistaId);
  const filas = await prisma.conductor.findMany({
    where: { transportistaId },
    orderBy: { id: "asc" },
    include: {
      usuario: { select: { correo: true, telefono: true, estado: true } },
      rutas: { where: { estado: { notIn: [EstadoRuta.COMPLETADA, EstadoRuta.CANCELADA] }, fechaSalida: { gte: diaLocal(new Date()).gte } }, orderBy: { fechaSalida: "asc" }, take: 1 },
    },
  });
  res.json(
    filas.map(({ id, nombre, cedula, licencia, vencimientoLicencia, usuario, rutas: [r] }) => ({
      id, nombre, cedula, licencia,
      vencimientoLicencia: vencimientoLicencia && formatearFecha(vencimientoLicencia), estadoLicencia: estadoDocumento(vencimientoLicencia),
      usuario: usuario ? { email: usuario.correo, telefono: usuario.telefono, activo: usuario.estado === EstadoUsuario.ACTIVO, estado: usuario.estado } : null,
      rutaActual: r ? { id: r.id, placa: r.camionPlaca, fechaSalida: r.fechaSalida, estadoOperativo: aEstadoOperativo(r.estado as EstadoRuta) } : null,
      calificacion: promedios.get(id) ?? null,
    })),
  );
});

const vencimientoLicencia = esquemaFecha.transform(parsearFecha);
const nuevo = z.object({ ...invitado, cedula: digitos(/^\d{11}$/, "La cédula tiene 11 dígitos"), licencia: texto(20), vencimientoLicencia }).strict();
const cambio = z.object({ activo: z.boolean().optional(), vencimientoLicencia: vencimientoLicencia.optional() }).strict()
  .refine((d) => Object.keys(d).length > 0, "Indica qué cambiar");

conductoresRouter.post("/", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  res.status(201).json(await crearConductor(req.usuario.transportistaId ?? -1, nuevo.parse(req.body)));
});

conductoresRouter.patch("/:id", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const alcance = { transportistaId: req.usuario.transportistaId ?? -1, id: idParam(req.params.id) };
  const d = cambio.parse(req.body);
  if (d.vencimientoLicencia) await guardarVencimientoLicencia(alcance, d.vencimientoLicencia);
  if (d.activo !== undefined) await activarConductor(alcance, d.activo);
  res.status(204).end();
});

conductoresRouter.post("/:id/invitacion", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  await reinvitarConductor({ transportistaId: req.usuario.transportistaId ?? -1, id: idParam(req.params.id) });
  res.status(204).end();
});

documentar(conductoresRouter, {
  "POST /": nuevo,
  "PATCH /:id": cambio,
});
