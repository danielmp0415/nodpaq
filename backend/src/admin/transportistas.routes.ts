import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { EstadoTransportista } from "../core/estados.js";
import { listarTransportistas, revisarTransportista } from "../core/transportistas/transportistas.service.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";

export const transportistasAdminRouter = Router();
transportistasAdminRouter.use(requireAuth("ADMIN_PLATAFORMA"));

const consulta = z.object({ estado: z.enum(Object.values(EstadoTransportista) as [string, ...string[]]).optional() });
const parametros = z.object({ id: z.coerce.number().int().positive() });
const cuerpo = z.object({ estado: z.enum([EstadoTransportista.APROBADO, EstadoTransportista.RECHAZADO]) });

transportistasAdminRouter.get("/", async (req, res) => {
  const { estado } = consulta.parse(req.query);
  res.json(await listarTransportistas(estado as EstadoTransportista | undefined));
});

transportistasAdminRouter.patch("/:id", async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { estado } = cuerpo.parse(req.body);
  await revisarTransportista(id, estado);
  registrarEvento("transportista_revisado", { cuenta: cuentaDe(req.usuario), transportista: id, estado });
  res.status(204).end();
});
