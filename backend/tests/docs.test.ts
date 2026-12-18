import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { z } from "zod";
import { documentar, especificacion } from "../src/http/docs.js";

type Op = { parameters: unknown[]; requestBody?: { content: Record<string, { schema: { properties: object } }> } };
const pathsDe = (spec: object) => (spec as { paths: Record<string, Record<string, Op>> }).paths;

const app = createApp();

describe("documentación de la API", () => {
  it("arma los paths desde los routers montados", () => {
    const router = express.Router();
    router.get("/", () => undefined);
    router.get("/:id/fotos/:foto", () => undefined);
    router.patch("/:id/fotos/:foto", () => undefined);
    documentar(router, { "PATCH /:id/fotos/:foto": z.object({ titulo: z.string() }) });
    const paths = pathsDe(especificacion([["/cosas", router]]));
    expect(Object.keys(paths)).toEqual(["/cosas", "/cosas/{id}/fotos/{foto}"]);
    expect(Object.keys(paths["/cosas/{id}/fotos/{foto}"])).toEqual(["get", "patch"]);
    expect(paths["/cosas/{id}/fotos/{foto}"].get.parameters).toHaveLength(2);
    expect(paths["/cosas/{id}/fotos/{foto}"].get.requestBody).toBeUndefined();
    expect(paths["/cosas/{id}/fotos/{foto}"].patch.requestBody?.content["application/json"].schema.properties).toHaveProperty("titulo");
  });

  it("una ruta con archivo acepta multipart, y JSON si además tiene esquema", () => {
    const router = express.Router();
    router.put("/logo", () => undefined);
    router.post("/foto", () => undefined);
    documentar(router, { "PUT /logo": { archivo: "logo" }, "POST /foto": { esquema: z.object({ nota: z.string() }), archivo: "foto" } });
    const paths = pathsDe(especificacion([["/x", router]]));
    expect(Object.keys(paths["/x/logo"].put.requestBody?.content ?? {})).toEqual(["multipart/form-data"]);
    const foto = paths["/x/foto"].post.requestBody?.content ?? {};
    expect(Object.keys(foto["multipart/form-data"].schema.properties)).toEqual(["nota", "foto"]);
    expect(foto["application/json"].schema.properties).toHaveProperty("nota");
  });

  it("falla si se documenta una ruta que el router no tiene", () => {
    const router = express.Router();
    router.post("/", () => undefined);
    documentar(router, { "POST /viejo": z.object({}) });
    expect(() => especificacion([["/y", router]])).toThrow("rutas inexistentes POST /viejo");
  });

  it("sirve la especificación con las rutas reales", async () => {
    const res = await request(app).get("/docs/openapi.json");
    expect(res.status).toBe(200);
    const spec = res.body as { openapi: string; paths: Record<string, object> };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/auth/login"]).toHaveProperty("post.requestBody.content.application/json.schema.properties.email");
  });

  it("sirve la página, su arranque y los recursos de swagger-ui", async () => {
    expect((await request(app).get("/docs")).headers.location).toBe("/docs/");
    const pagina = await request(app).get("/docs/");
    expect(pagina.text).toContain("swagger-ui-bundle.js");
    expect((await request(app).get("/docs/arranque.js")).text).toContain("openapi.json");
    expect((await request(app).get("/docs/swagger-ui.css")).status).toBe(200);
  });
});
