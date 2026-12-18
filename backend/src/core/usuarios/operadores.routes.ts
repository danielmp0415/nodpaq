import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { cambiarOperador, crearOperador, listarOperadores, reinvitarOperador } from "./operadores.service.js";
import { idParam } from "../../http/validacion.js";
import { invitado } from "./validacion.js";
import { cuentaDe, registrarEvento } from "../../lib/registro.js";
import { documentar } from "../../http/docs.js";

/** Usuarios operadores (rol CLIENTE) de la empresa, gestionados por su administrador. */
export const operadoresRouter = Router();
operadoresRouter.use(requireAuth("ADMIN_CLIENTE"));

const sucursalId = z.number().int().positive();
const nuevo = z.object({ ...invitado, sucursalId }).strict();
const cambio = z.object({ sucursalId: sucursalId.optional(), activo: z.boolean().optional() }).strict();

operadoresRouter.get("/", async (req, res) => {
  res.json(await listarOperadores(req.usuario.clienteId ?? -1));
});

operadoresRouter.post("/", async (req, res) => {
  const o = await crearOperador(req.usuario.clienteId ?? -1, nuevo.parse(req.body));
  registrarEvento("operador_creado", { cuenta: cuentaDe(req.usuario), operador: o.id });
  res.status(201).json(o);
});

operadoresRouter.patch("/:id", async (req, res) => {
  const alcance = { empresaId: req.usuario.clienteId ?? -1, id: idParam(req.params.id) };
  const d = cambio.parse(req.body);
  const o = await cambiarOperador(alcance, d);
  registrarEvento("operador_cambiado", { cuenta: cuentaDe(req.usuario), operador: alcance.id, ...d });
  res.json(o);
});

operadoresRouter.post("/:id/invitacion", async (req, res) => {
  await reinvitarOperador({ empresaId: req.usuario.clienteId ?? -1, id: idParam(req.params.id) });
  res.status(204).end();
});

documentar(operadoresRouter, {
  "POST /": nuevo,
  "PATCH /:id": cambio,
});
