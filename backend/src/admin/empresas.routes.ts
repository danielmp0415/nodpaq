import { Router } from "express";
import { z } from "zod";
import { EstadoEmpresa } from "../core/estados.js";
import { requireAuth } from "../http/autenticacion.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";
import { activarUsuarioDeEmpresa, cambiarEstadoEmpresa, listarEmpresas, sucursalesDeEmpresa, usuariosDeEmpresa } from "./empresas.service.js";
import { documentar } from "../http/docs.js";

export const empresasAdminRouter = Router();
empresasAdminRouter.use(requireAuth("ADMIN_PLATAFORMA"));

const id = z.coerce.number().int().positive();
const parametros = z.object({ id });
const deUsuario = z.object({ id, usuarioId: id });
const estado = z.object({ estado: z.enum([EstadoEmpresa.ACTIVO, EstadoEmpresa.SUSPENDIDA]) }).strict();
const activo = z.object({ activo: z.boolean() }).strict();

empresasAdminRouter.get("/", async (_req, res) => {
  res.json(await listarEmpresas());
});

empresasAdminRouter.get("/:id/usuarios", async (req, res) => {
  res.json(await usuariosDeEmpresa(parametros.parse(req.params).id));
});

empresasAdminRouter.get("/:id/sucursales", async (req, res) => {
  res.json(await sucursalesDeEmpresa(parametros.parse(req.params).id));
});

empresasAdminRouter.patch("/:id", async (req, res) => {
  const empresa = parametros.parse(req.params).id;
  const nuevo = estado.parse(req.body).estado;
  await cambiarEstadoEmpresa(empresa, nuevo);
  registrarEvento("empresa_cambiada", { cuenta: cuentaDe(req.usuario), empresa, estado: nuevo });
  res.status(204).end();
});

empresasAdminRouter.patch("/:id/usuarios/:usuarioId", async (req, res) => {
  const { id: empresaId, usuarioId } = deUsuario.parse(req.params);
  const { activo: valor } = activo.parse(req.body);
  await activarUsuarioDeEmpresa({ empresaId, id: usuarioId }, valor);
  registrarEvento("usuario_cambiado", { cuenta: cuentaDe(req.usuario), empresa: empresaId, usuario: usuarioId, activo: valor });
  res.status(204).end();
});

documentar(empresasAdminRouter, {
  "PATCH /:id": estado,
  "PATCH /:id/usuarios/:usuarioId": activo,
});
