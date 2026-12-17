import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { cuentaDe, registrarEvento } from "../../lib/registro.js";
import { esquemaResolucion, listarReclamos, resolverReclamo } from "./reclamos.service.js";

// La plataforma atiende los reclamos; el cliente los abre desde su pedido (POST /pedidos/:id/reclamo).
export const reclamosRouter = Router();
const plataforma = requireAuth("ADMIN_PLATAFORMA");
const consulta = z.object({ abiertos: z.stringbool().optional() });
const parametros = z.object({ id: z.coerce.number().int().positive() });

reclamosRouter.get("/", plataforma, async (req, res) => {
  res.json(await listarReclamos(consulta.parse(req.query).abiertos ?? false));
});

reclamosRouter.patch("/:id", plataforma, async (req, res) => {
  const r = await resolverReclamo(req.usuario, { id: parametros.parse(req.params).id, nota: esquemaResolucion.parse(req.body).nota });
  registrarEvento("reclamo_resuelto", { cuenta: cuentaDe(req.usuario), reclamo: r.id });
  res.json(r);
});
