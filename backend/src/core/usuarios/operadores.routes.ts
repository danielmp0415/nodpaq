import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { cambiarOperador, crearOperador, listarOperadores } from "./operadores.service.js";
import { idDeRuta, invitado } from "./validacion.js";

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
  res.status(201).json(await crearOperador(req.usuario.clienteId ?? -1, nuevo.parse(req.body)));
});

operadoresRouter.patch("/:id", async (req, res) => {
  const alcance = { empresaId: req.usuario.clienteId ?? -1, id: idDeRuta(req.params.id) };
  res.json(await cambiarOperador(alcance, cambio.parse(req.body)));
});
