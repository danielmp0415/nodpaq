import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { EstadoTransportista } from "../core/estados.js";
import { activarUsuarioDeTransportista, listarTransportistas, revisarTransportista, suspenderTransportista, usuariosDeTransportista } from "../core/transportistas/transportistas.service.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";
import { prisma } from "../db.js";
import { AppError } from "../http/errores.js";
import { camionDTO } from "../core/camiones/camiones.routes.js";
import { documentar } from "../http/docs.js";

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

transportistasAdminRouter.get("/:id/usuarios", async (req, res) => {
  res.json(await usuariosDeTransportista(parametros.parse(req.params).id));
});

transportistasAdminRouter.get("/:id/camiones", async (req, res) => {
  const { id } = parametros.parse(req.params);
  const t = await prisma.transportista.findUnique({ where: { id }, select: { camiones: { orderBy: { placa: "asc" } } } });
  if (!t) throw new AppError(404, "Transportista no encontrado");
  res.json(t.camiones.map(camionDTO));
});

const suspension = z.object({ suspendido: z.boolean() }).strict();

transportistasAdminRouter.patch("/:id/suspension", async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { suspendido } = suspension.parse(req.body);
  await suspenderTransportista(id, suspendido);
  registrarEvento("transportista_suspendido", { cuenta: cuentaDe(req.usuario), transportista: id, suspendido });
  res.status(204).end();
});

const deUsuario = z.object({ id: parametros.shape.id, usuarioId: parametros.shape.id });
const activo = z.object({ activo: z.boolean() }).strict();

transportistasAdminRouter.patch("/:id/usuarios/:usuarioId", async (req, res) => {
  const { id: transportistaId, usuarioId } = deUsuario.parse(req.params);
  const { activo: valor } = activo.parse(req.body);
  await activarUsuarioDeTransportista({ transportistaId, id: usuarioId }, valor);
  registrarEvento("usuario_cambiado", { cuenta: cuentaDe(req.usuario), transportista: transportistaId, usuario: usuarioId, activo: valor });
  res.status(204).end();
});

documentar(transportistasAdminRouter, {
  "PATCH /:id": cuerpo,
  "PATCH /:id/suspension": suspension,
  "PATCH /:id/usuarios/:usuarioId": activo,
});
