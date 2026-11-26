import { Router } from "express";
import { requireAuth } from "../../http/autenticacion.js";
import { crearPedido, esquemaNuevoPedido } from "./pedidos.service.js";

export const pedidosRouter = Router();

pedidosRouter.post("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  res.status(201).json(await crearPedido(req.usuario, esquemaNuevoPedido.parse(req.body)));
});
