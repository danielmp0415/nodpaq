import { Router } from "express";
import { requireAuth } from "../../http/autenticacion.js";
import { listarCalificaciones } from "./calificaciones.service.js";

export const calificacionesRouter = Router();

calificacionesRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA", "ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await listarCalificaciones(req.usuario));
});
