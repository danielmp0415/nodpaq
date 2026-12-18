import { Router } from "express";
import { requireAuth } from "../../http/autenticacion.js";
import { idParam } from "../../http/validacion.js";
import { borrarIndisponibilidad, crearIndisponibilidad, esquemaIndisponibilidad, listarIndisponibilidades } from "./indisponibilidad.service.js";
import { documentar } from "../../http/docs.js";

export const indisponibilidadesRouter = Router();
const admin = requireAuth("ADMIN_TRANSPORTISTA");

indisponibilidadesRouter.get("/", admin, async (req, res) => {
  res.json(await listarIndisponibilidades(req.usuario.transportistaId ?? -1));
});

indisponibilidadesRouter.post("/", admin, async (req, res) => {
  res.status(201).json(await crearIndisponibilidad(req.usuario.transportistaId ?? -1, esquemaIndisponibilidad.parse(req.body)));
});

indisponibilidadesRouter.delete("/:id", admin, async (req, res) => {
  await borrarIndisponibilidad(req.usuario.transportistaId ?? -1, idParam(req.params.id));
  res.status(204).end();
});

documentar(indisponibilidadesRouter, {
  "POST /": esquemaIndisponibilidad,
});
