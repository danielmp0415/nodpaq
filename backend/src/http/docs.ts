import express, { type Router } from "express";
import getAbsoluteFSPath from "swagger-ui-dist/absolute-path.js";

type Operacion = { tags: string[]; parameters: object[]; responses: object; requestBody?: object };
type Paths = Record<string, Record<string, Operacion>>;

const CON_CUERPO = new Set(["post", "put", "patch"]);

// Express escribe «/:id»; OpenAPI, «/{id}».
const aOpenApi = (ruta: string) => ruta.replace(/:(\w+)/g, "{$1}").replace(/\/$/, "") || "/";

function operacion(tag: string, ruta: string, metodo: string): Operacion {
  const parameters = [...ruta.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name, in: "path", required: true, schema: { type: "string" },
  }));
  const op: Operacion = { tags: [tag], parameters, responses: { default: { description: "Respuesta" } } };
  if (CON_CUERPO.has(metodo)) op.requestBody = { content: { "application/json": { schema: { type: "object" } } } };
  return op;
}

// Lee las rutas de cada router montado: la documentación no se desfasa del código.
export function especificacion(routers: [string, Router][]): object {
  const paths: Paths = {};
  for (const [base, router] of routers) {
    for (const { route } of router.stack) {
      if (!route) continue;
      const ruta = aOpenApi(base + route.path);
      for (const metodo of new Set(route.stack.map((capa) => capa.method))) (paths[ruta] ??= {})[metodo] = operacion(base, ruta, metodo);
    }
  }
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
