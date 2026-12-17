import { Router } from "express";
import { requireAuth } from "../http/autenticacion.js";
import { esquemaFiltroFacturas, facturasDelCliente } from "./facturas.service.js";

export const facturasRouter = Router();

facturasRouter.get("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  res.json(await facturasDelCliente(req.usuario, esquemaFiltroFacturas.parse(req.query)));
});
