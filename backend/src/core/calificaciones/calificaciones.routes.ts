import { Router } from "express";
import { requireAuth } from "../../http/autenticacion.js";
import { evolucionCalificaciones, listarCalificaciones } from "./calificaciones.service.js";

export const calificacionesRouter = Router();

calificacionesRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA", "ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await listarCalificaciones(req.usuario));
});
calificacionesRouter.get("/evolucion", requireAuth("ADMIN_PLATAFORMA"), async (_req, res) => {
  res.json(await evolucionCalificaciones());
});
