import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError, manejadorErrores } from "../src/http/errores.js";

const app = express();
app.get("/app", () => {
  throw new AppError(409, "Conflicto");
});
app.get("/zod", () => {
  z.object({ a: z.string() }).parse({});
});
app.get("/boom", () => {
  throw new Error("boom");
});
app.get("/expuesto", () => {
  throw Object.assign(new Error("detalle interno"), { status: 400, expose: true });
});
app.get("/oculto", () => {
  throw Object.assign(new Error("detalle interno"), { status: 400, expose: false });
});
app.get("/abortado", () => {
  // Lo que lanza res.sendFile cuando el cliente cierra la conexión a mitad de la descarga.
  throw Object.assign(new Error("Request aborted"), { code: "ECONNABORTED" });
});
app.use(manejadorErrores);

describe("manejadorErrores", () => {
  it("AppError usa su status y mensaje", async () => {
    const res = await request(app).get("/app");
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Conflicto" });
  });

  it("ZodError responde 400 con detalles", async () => {
    const res = await request(app).get("/zod");
    expect(res.status).toBe(400);
    const body = res.body as { error: string; detalles: unknown[] };
    expect(body.error).toBe("Datos inválidos");
    expect(body.detalles).toHaveLength(1);
  });

  it("error 4xx expuesto de Express responde su status con mensaje genérico; uno no expuesto → 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await request(app).get("/expuesto");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Solicitud inválida" });
    expect((await request(app).get("/oculto")).status).toBe(500);
  });

  it("error desconocido responde 500 genérico", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await request(app).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Error interno" });
  });

  it("si el cliente cortó la conexión no se registra como error (ni alerta)", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await request(app).get("/abortado");
    expect(consola).not.toHaveBeenCalled();
  });
});
