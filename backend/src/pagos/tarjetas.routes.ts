import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { digitos, idParam, texto } from "../http/validacion.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";
import { eliminarTarjeta, listarTarjetas, predeterminarTarjeta, registrarTarjeta } from "./tarjetas.service.js";
import { documentar } from "../http/docs.js";

export const tarjetasRouter = Router();

const nueva = z.object({
  numero: digitos(/^\d{13,19}$/, "Número de tarjeta inválido"),
  mes: z.number().int().min(1).max(12),
  anio: z.number().int().min(2000).max(2100),
  cvv: z.string().regex(/^\d{3,4}$/, "CVV inválido"),
  titular: texto(100),
}).strict();
const empresa = (u: { clienteId: number | null }) => u.clienteId ?? -1;

// Solo el admin de la empresa; el operador ve la tarjeta a cobrar en la factura.
tarjetasRouter.get("/", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  res.json(await listarTarjetas(empresa(req.usuario)));
});

tarjetasRouter.post("/", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  const t = await registrarTarjeta(empresa(req.usuario), nueva.parse(req.body));
  registrarEvento("tarjeta_registrada", { cuenta: cuentaDe(req.usuario), tarjeta: t.id });
  res.status(201).json(t);
});

tarjetasRouter.patch("/:id/predeterminada", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  res.json(await predeterminarTarjeta(empresa(req.usuario), idParam(req.params.id)));
});

tarjetasRouter.delete("/:id", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  const id = idParam(req.params.id);
  const quedan = await eliminarTarjeta(empresa(req.usuario), id);
  registrarEvento("tarjeta_eliminada", { cuenta: cuentaDe(req.usuario), tarjeta: id });
  res.json(quedan);
});

documentar(tarjetasRouter, {
  "POST /": nueva,
});
