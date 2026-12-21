import express, { Router } from "express";
import { z } from "zod";
import { sesionDeToken } from "../core/auth/sesion.js";
import { prisma } from "../db.js";
import { cuentaDe, registrarErrorNavegador } from "../lib/registro.js";
import { leerCookie } from "./cookies.js";
import { limitar } from "./limite.js";

/** Errores que el frontend no pudo manejar. Abierto (el fallo puede ser en el login): por eso tope por IP, cuerpo chico y sin alertas. */
export const erroresNavegadorRouter = Router();

// Un mensaje de error puede arrastrar datos del usuario: se tapan las palabras con «@» (correos; sin regex que retroceda) y los números largos (cédulas, tarjetas, teléfonos).
// Lo manda cualquiera y lo lee quien revisa Grafana: en el mensaje se tapan los enlaces para que no sirva de cebo («entra a …»).
// El stack los conserva: son las URLs de los assets, que hacen falta para traducirlo con los source maps.
export const sinEnlaces = (texto: string) => texto.replace(/\S+/g, (p) => (p.includes("://") || p.toLowerCase().startsWith("www.") ? "[enlace]" : p));

export const limpiar = (texto: string) => texto.replace(/\S+/g, (palabra) => (palabra.includes("@") ? "[correo]" : palabra)).replace(/\d{7,}/g, "[número]");

const esquema = z.object({
  tipo: z.enum(["render", "error", "promesa"]),
  mensaje: z.string().min(1).max(500).transform((m) => sinEnlaces(limpiar(m))),
  stack: z.string().max(4000).transform(limpiar).optional(),
  ruta: z.string().max(200).regex(/^\/[^?#]*$/, "Solo la ruta, sin «?» ni «#»"),
}).strict();

const reportes = limitar({ nombre: "errores-navegador", max: 10, ventanaMs: 60_000, mensaje: "Demasiados reportes de error" });

// También se guarda (sin IP) en la tabla error_navegador; en Grafana sale el del log. El job lo borra a los 30 días.
erroresNavegadorRouter.post("/", express.json({ limit: "8kb" }), reportes, async (req, res) => {
  const { mensaje, ...datos } = esquema.parse(req.body);
  const token = leerCookie(req, "sesion");
  const cuenta = cuentaDe(token ? sesionDeToken(token) : null);
  registrarErrorNavegador({ error: mensaje, ...datos, cuenta });
  await prisma.errorNavegador.create({ data: { mensaje, ...datos, cuenta: cuenta ?? null } });
  res.status(204).end();
});

const DIA = 24 * 60 * 60_000;
/** Job: borra los de más de 30 días. */
export const limpiarErroresNavegador = async (ahora: Date) =>
  void (await prisma.errorNavegador.deleteMany({ where: { fecha: { lt: new Date(ahora.getTime() - 30 * DIA) } } }));
