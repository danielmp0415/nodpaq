import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { facturaDelPedido } from "./pedidos.factura.js";
import { planDelPedido } from "./pedidos.plan.js";
import { crearPedido, esquemaNuevoPedido, listarPedidos, obtenerPedidoVisible } from "./pedidos.service.js";

export const pedidosRouter = Router();

const entero = z.coerce.number().int().positive();
const consulta = z.object({ sucursalId: entero.optional() });
const parametros = z.object({ id: entero });
const lectores = requireAuth("ADMIN_CLIENTE", "CLIENTE", "ADMIN_PLATAFORMA");

pedidosRouter.post("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  res.status(201).json(await crearPedido(req.usuario, esquemaNuevoPedido.parse(req.body)));
});

pedidosRouter.get("/", lectores, async (req, res) => {
  res.json(await listarPedidos(req.usuario, consulta.parse(req.query).sucursalId));
});

pedidosRouter.get("/:id", lectores, async (req, res) => {
  res.json(await obtenerPedidoVisible(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/ruta", lectores, async (req, res) => {
  res.json(await planDelPedido(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/factura", lectores, async (req, res) => {
  res.json(await facturaDelPedido(req.usuario, parametros.parse(req.params).id));
});
