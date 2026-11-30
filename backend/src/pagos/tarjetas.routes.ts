import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../http/autenticacion.js";
import { eliminarTarjeta, listarTarjetas, predeterminarTarjeta, registrarTarjeta } from "./tarjetas.service.js";

export const tarjetasRouter = Router();

const nueva = z.object({
  numero: z.string().transform((s) => s.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{13,19}$/, "Número de tarjeta inválido")),
  mes: z.number().int().min(1).max(12),
  anio: z.number().int().min(2000).max(2100),
  cvv: z.string().regex(/^\d{3,4}$/, "CVV inválido"),
  titular: z.string().trim().min(1).max(100),
}).strict();
const id = (p: { id?: string }) => z.coerce.number().int().positive().catch(-1).parse(p.id);
const empresa = (u: { clienteId: number | null }) => u.clienteId ?? -1;

// El operador ve la tarjeta que se cobrará; solo el admin de la empresa las gestiona.
tarjetasRouter.get("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  res.json(await listarTarjetas(empresa(req.usuario)));
});

tarjetasRouter.post("/", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  res.status(201).json(await registrarTarjeta(empresa(req.usuario), nueva.parse(req.body)));
});

tarjetasRouter.patch("/:id/predeterminada", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  res.json(await predeterminarTarjeta(empresa(req.usuario), id(req.params)));
});

tarjetasRouter.delete("/:id", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  res.json(await eliminarTarjeta(empresa(req.usuario), id(req.params)));
});
