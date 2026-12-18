import express, { type Router } from "express";
import getAbsoluteFSPath from "swagger-ui-dist/absolute-path.js";
import { z } from "zod";

type Operacion = { tags: string[]; parameters: object[]; responses: object; requestBody?: object };
type Paths = Record<string, Record<string, Operacion>>;
type JsonSchema = { properties?: Record<string, unknown> };
/** Esquema del cuerpo en JSON; con `archivo`, la ruta también acepta multipart con ese archivo. */
export type Cuerpo = z.ZodType | { esquema?: z.ZodType; archivo: string };
/** Claves como en el router: «POST /:id/reclamo». */
export type Cuerpos = Record<string, Cuerpo>;

const registrados = new WeakMap<Router, Cuerpos>();

/** Asocia a cada ruta del router el esquema Zod de su cuerpo, para la documentación de /docs. */
export const documentar = (router: Router, cuerpos: Cuerpos) => { registrados.set(router, cuerpos); };

// io "input": lo que el cliente envía, antes de los transform.
const json = (esquema: z.ZodType) => z.toJSONSchema(esquema, { io: "input", unrepresentable: "any" }) as JsonSchema;

function cuerpoOpenApi(cuerpo: Cuerpo): object {
  if (cuerpo instanceof z.ZodType) return { required: true, content: { "application/json": { schema: json(cuerpo) } } };
  const campos = cuerpo.esquema ? json(cuerpo.esquema) : {};
  const multipart = { type: "object", properties: { ...campos.properties, [cuerpo.archivo]: { type: "string", format: "binary" } } };
  const content: Record<string, object> = { "multipart/form-data": { schema: multipart } };
  if (cuerpo.esquema) content["application/json"] = { schema: campos };
  return { content };
}

// Express escribe «/:id»; OpenAPI, «/{id}».
const aOpenApi = (ruta: string) => ruta.replace(/:(\w+)/g, "{$1}").replace(/\/$/, "") || "/";

function operacion(tag: string, ruta: string, cuerpo?: Cuerpo): Operacion {
  const parameters = [...ruta.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name, in: "path", required: true, schema: { type: "string" },
  }));
  const op: Operacion = { tags: [tag], parameters, responses: { default: { description: "Respuesta" } } };
  if (cuerpo) op.requestBody = cuerpoOpenApi(cuerpo);
  return op;
}

// Agrega las rutas de un router; falla si documentar() nombra una ruta que el router no tiene.
function agregarRouter(paths: Paths, base: string, router: Router): void {
  const pendientes = new Map(Object.entries(registrados.get(router) ?? {}));
  for (const { route } of router.stack) {
    if (!route) continue;
    const ruta = aOpenApi(base + route.path);
    for (const metodo of new Set(route.stack.map((capa) => capa.method))) {
      const clave = `${metodo.toUpperCase()} ${route.path}`;
      (paths[ruta] ??= {})[metodo] = operacion(base, ruta, pendientes.get(clave));
      pendientes.delete(clave);
    }
  }
  if (pendientes.size > 0) throw new Error(`documentar(${base}): rutas inexistentes ${[...pendientes.keys()].join(", ")}`);
}

// Lee las rutas de cada router montado: la documentación no se desfasa del código.
export function especificacion(routers: [string, Router][]): object {
  const paths: Paths = {};
  for (const [base, router] of routers) agregarRouter(paths, base, router);
  return {
    openapi: "3.1.0",
    info: { title: "Carga Compartida API", version: "0.1.0" },
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } },
    security: [{ bearer: [] }],
    paths,
  };
}

// El arranque va en un archivo aparte: la CSP de helmet no deja correr scripts en línea.
const HTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>API · Carga Compartida</title>
<link rel="stylesheet" href="swagger-ui.css"></head><body><div id="swagger-ui"></div>
<script src="swagger-ui-bundle.js"></script><script src="arranque.js"></script></body></html>`;
const ARRANQUE = `SwaggerUIBundle({ url: "openapi.json", dom_id: "#swagger-ui", persistAuthorization: true });`;

export function docsRouter(routers: [string, Router][]): Router {
  const router = express.Router();
  const spec = especificacion(routers);
  router.get("/", (req, res) => {
    if (!req.originalUrl.endsWith("/")) return res.redirect(req.baseUrl + "/"); // rutas relativas de los recursos
    res.type("html").send(HTML);
  });
  router.get("/openapi.json", (_req, res) => { res.json(spec); });
  router.get("/arranque.js", (_req, res) => { res.type("js").send(ARRANQUE); });
  router.use(express.static(getAbsoluteFSPath(), { index: false }));
  return router;
}
