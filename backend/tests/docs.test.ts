import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { especificacion } from "../src/http/docs.js";

const app = createApp();

describe("documentación de la API", () => {
  it("arma los paths desde los routers montados", () => {
    const router = express.Router();
    router.get("/", () => undefined);
    router.get("/:id/fotos/:foto", () => undefined);
    router.patch("/:id/fotos/:foto", () => undefined);
    const { paths } = especificacion([["/cosas", router]]) as { paths: Record<string, Record<string, { parameters: unknown[]; requestBody?: unknown }>> };
    expect(Object.keys(paths)).toEqual(["/cosas", "/cosas/{id}/fotos/{foto}"]);
    expect(Object.keys(paths["/cosas/{id}/fotos/{foto}"])).toEqual(["get", "patch"]);
    expect(paths["/cosas/{id}/fotos/{foto}"].get.parameters).toHaveLength(2);
    expect(paths["/cosas/{id}/fotos/{foto}"].get.requestBody).toBeUndefined();
    expect(paths["/cosas/{id}/fotos/{foto}"].patch.requestBody).toBeDefined();
  });

  it("sirve la especificación con las rutas reales", async () => {
    const res = await request(app).get("/docs/openapi.json");
    expect(res.status).toBe(200);
    const spec = res.body as { openapi: string; paths: Record<string, object> };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/auth/login"]).toHaveProperty("post");
  });

  it("sirve la página, su arranque y los recursos de swagger-ui", async () => {
    expect((await request(app).get("/docs")).headers.location).toBe("/docs/");
    const pagina = await request(app).get("/docs/");
    expect(pagina.text).toContain("swagger-ui-bundle.js");
    expect((await request(app).get("/docs/arranque.js")).text).toContain("openapi.json");
    expect((await request(app).get("/docs/swagger-ui.css")).status).toBe(200);
  });
});
