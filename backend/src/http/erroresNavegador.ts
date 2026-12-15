import express, { Router } from "express";
import { z } from "zod";
import { sesionDeToken } from "../core/auth/sesion.js";
import { cuentaDe, registrarErrorNavegador } from "../lib/registro.js";
import { leerCookie } from "./cookies.js";
import { limitar } from "./limite.js";

/** Errores que el frontend no pudo manejar. Abierto (el fallo puede ser en el login): por eso tope por IP, cuerpo chico y sin alertas. */
export const erroresNavegadorRouter = Router();

// Un mensaje de error puede arrastrar datos del usuario: se tapan las palabras con «@» (correos; sin regex que retroceda) y los números largos (cédulas, tarjetas, teléfonos).
export const limpiar = (texto: string) => texto.replace(/\S+/g, (palabra) => (palabra.includes("@") ? "[correo]" : palabra)).replace(/\d{7,}/g, "[número]");

const esquema = z.object({
  tipo: z.enum(["render", "error", "promesa"]),
  mensaje: z.string().min(1).max(500).transform(limpiar),
  stack: z.string().max(4000).transform(limpiar).optional(),
  ruta: z.string().max(200).regex(/^\/[^?#]*$/, "Solo la ruta, sin «?» ni «#»"),
}).strict();

const reportes = limitar({ nombre: "errores-navegador", max: 10, ventanaMs: 60_000, mensaje: "Demasiados reportes de error" });

erroresNavegadorRouter.post("/", express.json({ limit: "8kb" }), reportes, (req, res) => {
  const { mensaje, ...datos } = esquema.parse(req.body);
  const token = leerCookie(req, "sesion");
  registrarErrorNavegador({ error: mensaje, ...datos, cuenta: cuentaDe(token ? sesionDeToken(token) : null) });
  res.status(204).end();
});
