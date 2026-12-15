import { Router } from "express";
import { requireAuth } from "../http/autenticacion.js";
import { facturasPorCobrar } from "./cobros.service.js";

export const cobrosRouter = Router();

cobrosRouter.get("/", requireAuth("ADMIN_PLATAFORMA"), async (_req, res) => {
  res.json(await facturasPorCobrar());
});
