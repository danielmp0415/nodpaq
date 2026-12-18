import { Router } from "express";
import { z } from "zod";
import { EstadoLiquidacion } from "../core/estados.js";
import { requireAuth } from "../http/autenticacion.js";
import { listarLiquidaciones, pagarLiquidaciones } from "./liquidaciones.service.js";
import { documentar } from "../http/docs.js";

export const liquidacionesRouter = Router();

const consulta = z.object({ estado: z.enum([EstadoLiquidacion.PENDIENTE, EstadoLiquidacion.PAGADA]).optional() });
// Sin `ids` se pagan todas las pendientes.
const pago = z.object({ ids: z.array(z.number().int().positive()).min(1).max(500).optional() }).strict();

// El admin del transportista ve solo las suyas; la plataforma, todas.
liquidacionesRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA", "ADMIN_PLATAFORMA"), async (req, res) => {
  const { estado } = consulta.parse(req.query);
  const { rol, transportistaId } = req.usuario;
  const propias = rol === "ADMIN_TRANSPORTISTA" ? { transportistaId: transportistaId ?? -1 } : {};
  res.json(await listarLiquidaciones({ ...propias, ...(estado && { estado }) }));
});

liquidacionesRouter.post("/pagar", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await pagarLiquidaciones(pago.parse(req.body).ids));
});

documentar(liquidacionesRouter, {
  "POST /pagar": pago,
});
