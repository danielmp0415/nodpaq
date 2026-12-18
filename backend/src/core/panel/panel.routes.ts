import { Router } from "express";
import { z } from "zod";
import { esquemaMes } from "../../lib/meses.js";
import { requireAuth } from "../../http/autenticacion.js";
import { panelEmpresa, panelPlataforma } from "./panel.service.js";
import { panelTransportista } from "./panel.transportista.js";

export const panelRouter = Router();

const consulta = z.object({ mes: esquemaMes.optional() });

panelRouter.get("/empresa", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  res.json(await panelEmpresa(req.usuario, consulta.parse(req.query).mes));
});

panelRouter.get("/plataforma", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await panelPlataforma(consulta.parse(req.query).mes));
});

panelRouter.get("/transportista", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  res.json(await panelTransportista(req.usuario, consulta.parse(req.query).mes));
});
