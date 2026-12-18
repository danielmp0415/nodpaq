import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";
import { esquemaIncidencia, listarIncidencias, reportar, resolverIncidencia, tiposIncidencia } from "./incidencias.service.js";
import { camionesParaReasignar, reasignar } from "./reasignacion.service.js";
import { documentar } from "../http/docs.js";

export const incidenciasRouter = Router();
export const tiposIncidenciaRouter = Router();

const consulta = z.object({ abiertas: z.stringbool().optional() });
const resolucion = z.object({ resuelta: z.literal(true), nota: z.string().trim().max(255).optional() });
const parametros = z.object({ id: z.coerce.number().int().positive() });
const reasignacion = z.object({ placa: z.string().trim().min(1) });

incidenciasRouter.post("/", requireAuth("CONDUCTOR"), async (req, res) => {
  const i = await reportar(req.usuario, esquemaIncidencia.parse(req.body));
  registrarEvento("incidencia_reportada", { cuenta: cuentaDe(req.usuario), incidencia: i.id, pedido: i.pedidoId, tipo: i.tipo.nombre });
  res.status(201).json(i);
});

incidenciasRouter.get("/", requireAuth("ADMIN_PLATAFORMA", "ADMIN_TRANSPORTISTA", "CONDUCTOR"), async (req, res) => {
  res.json(await listarIncidencias(req.usuario, consulta.parse(req.query).abiertas ?? false));
});

incidenciasRouter.patch("/:id", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  const { nota } = resolucion.parse(req.body);
  res.json(await resolverIncidencia(req.usuario, { id: parametros.parse(req.params).id, nota }));
});

incidenciasRouter.get("/:id/camiones", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await camionesParaReasignar(parametros.parse(req.params).id));
});

incidenciasRouter.post("/:id/reasignar", requireAuth("ADMIN_PLATAFORMA"), async (req, res) => {
  const { placa } = reasignacion.parse(req.body);
  const i = await reasignar(req.usuario, { id: parametros.parse(req.params).id, placa });
  registrarEvento("camion_reasignado", { cuenta: cuentaDe(req.usuario), incidencia: i.id, ruta: i.rutaId, placa });
  res.json(i);
});

tiposIncidenciaRouter.get("/", requireAuth("CONDUCTOR", "ADMIN_PLATAFORMA"), async (_req, res) => {
  res.json(await tiposIncidencia());
});

documentar(incidenciasRouter, {
  "POST /": esquemaIncidencia,
  "PATCH /:id": resolucion,
  "POST /:id/reasignar": reasignacion,
});
