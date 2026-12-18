import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { enviarImagen } from "../../http/foto.js";
import { cuentaDe, registrarEvento } from "../../lib/registro.js";
import { esquemaResolucion, esquemaRespuesta, fotoDeReclamo, listarReclamos, momentosFoto, resolverReclamo, responderReclamo } from "./reclamos.service.js";
import { documentar } from "../../http/docs.js";

// La plataforma atiende los reclamos; el cliente los abre desde su pedido (POST /pedidos/:id/reclamo).
// El transportista ve y responde los de sus rutas (RF-02.11).
export const reclamosRouter = Router();
const plataforma = requireAuth("ADMIN_PLATAFORMA");
const lectores = requireAuth("ADMIN_PLATAFORMA", "ADMIN_TRANSPORTISTA");
const consulta = z.object({ abiertos: z.stringbool().optional() });
const parametros = z.object({ id: z.coerce.number().int().positive() });

reclamosRouter.get("/", lectores, async (req, res) => {
  res.json(await listarReclamos(req.usuario, consulta.parse(req.query).abiertos ?? false));
});

reclamosRouter.patch("/:id/respuesta", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  await responderReclamo(req.usuario, { id: parametros.parse(req.params).id, texto: esquemaRespuesta.parse(req.body).texto });
  res.status(204).end();
});

reclamosRouter.get("/:id/foto/:momento", lectores, async (req, res, next) => {
  const p = parametros.extend({ momento: momentosFoto }).parse(req.params);
  enviarImagen(res, next, { ...(await fotoDeReclamo(req.usuario, p)), sinFoto: `El pedido no tiene foto de la ${p.momento}` });
});

reclamosRouter.patch("/:id", plataforma, async (req, res) => {
  const r = await resolverReclamo(req.usuario, { id: parametros.parse(req.params).id, nota: esquemaResolucion.parse(req.body).nota });
  registrarEvento("reclamo_resuelto", { cuenta: cuentaDe(req.usuario), reclamo: r.id });
  res.json(r);
});

documentar(reclamosRouter, {
  "PATCH /:id/respuesta": esquemaRespuesta,
  "PATCH /:id": esquemaResolucion,
});
