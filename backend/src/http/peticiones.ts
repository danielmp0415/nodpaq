import { randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { contexto, cuentaDe, registrarInfo } from "../lib/registro.js";

const CERRADA_POR_CLIENTE = 499; // el mismo código que usa nginx

// Sin la parte de «?»: ahí pueden viajar datos que no deben quedar en los logs.
function rutaDe(req: Request): { url: string; ruta: string } {
  const url = req.originalUrl.split("?")[0].slice(0, 200);
  return { url, ruta: url.replace(/\/\d+(?=\/|$)/g, "/:id") }; // agrupa /pedidos/7 y /pedidos/8
}

/** Escribe una línea por petición y le pone un identificador, que también va en la respuesta (X-Request-Id). */
export const registrarPeticiones: RequestHandler = (req, res, next) => {
  const inicio = performance.now();
  const datos = { peticion: randomUUID(), ip: req.ip };
  res.setHeader("X-Request-Id", datos.peticion);
  res.on("close", () => {
    const usuario = req.usuario as Request["usuario"] | undefined; // solo existe en las rutas con sesión
    registrarInfo("Petición", {
      ...datos, metodo: req.method, ...rutaDe(req), codigo: res.writableFinished ? res.statusCode : CERRADA_POR_CLIENTE,
      ms: Math.round(performance.now() - inicio), rol: usuario?.rol, cuenta: cuentaDe(usuario),
    });
  });
  contexto.run(datos, next);
};
