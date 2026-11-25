import { Router } from "express";
import { z } from "zod";
import { cambiarDosPasos } from "../auth/dos-pasos.service.js";
import { requireAuth } from "../../http/autenticacion.js";

// Task 5 agrega aquí GET/PATCH /perfil y PATCH /perfil/password.
export const perfilRouter = Router();
perfilRouter.use(requireAuth());

const dosPasos = z.object({ activo: z.boolean(), password: z.string().min(1).max(72) });

perfilRouter.patch("/dos-pasos", async (req, res) => {
  await cambiarDosPasos(req.usuario, dosPasos.parse(req.body));
  res.status(204).end();
});
