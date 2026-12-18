import { Router } from "express";
import { requireAuth } from "../http/autenticacion.js";
import { bandejaDe, marcarLeidas } from "./bandeja.service.js";

export const bandejaRouter = Router();
const clientes = requireAuth("ADMIN_CLIENTE", "CLIENTE", "ADMIN_TRANSPORTISTA", "CONDUCTOR"); // la plataforma no tiene campana

bandejaRouter.get("/", clientes, async (req, res) => {
  res.json(await bandejaDe(req.usuario));
});

bandejaRouter.post("/leidas", clientes, async (req, res) => {
  await marcarLeidas(req.usuario);
  res.status(204).end();
});
