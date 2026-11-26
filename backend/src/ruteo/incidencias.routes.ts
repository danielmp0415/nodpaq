import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { esquemaIncidencia, listarIncidencias, reportar, resolverIncidencia, tiposIncidencia } from "./incidencias.service.js";

export const incidenciasRouter = Router();
export const tiposIncidenciaRouter = Router();

const consulta = z.object({ abiertas: z.stringbool().optional() });
const resolucion = z.object({ resuelta: z.literal(true), nota: z.string().trim().max(255).optional() });
const parametros = z.object({ id: z.coerce.number().int().positive() });

incidenciasRouter.post("/", requireAuth("CONDUCTOR"), async (req, res) => {
  res.status(201).json(await reportar(req.usuario, esquemaIncidencia.parse(req.body)));
});

incidenciasRouter.get("/", requireAuth("ADMIN_PLATAFORMA", "ADMIN_TRANSPORTISTA", "CONDUCTOR"), async (req, res) => {
  res.json(await listarIncidencias(req.usuario, consulta.parse(req.query).abiertas ?? false));
});

incidenciasRouter.patch("/:id", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  const { nota } = resolucion.parse(req.body);
  res.json(await resolverIncidencia(req.usuario, { id: parametros.parse(req.params).id, nota }));
});

tiposIncidenciaRouter.get("/", requireAuth("CONDUCTOR", "ADMIN_PLATAFORMA"), async (_req, res) => {
  res.json(await tiposIncidencia());
});
