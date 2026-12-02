import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { manejadorErrores } from "../src/http/errores.js";
import { limitar } from "../src/http/limite.js";
import { enviarCorreo } from "../src/lib/correo.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const mini = () => {
  const app = express();
  app.use(express.json());
  app.post("/ip", limitar({ max: 2, ventanaMs: 60_000, mensaje: "Para" }), (_req, res) => void res.status(204).end());
  app.post("/clave", limitar({ max: 1, ventanaMs: 60_000, mensaje: "Para", clave: (req) => String((req.body as { k?: string }).k) }), (_req, res) => void res.status(204).end());
  app.use(manejadorErrores);
  return app;
};

describe("limitar", () => {
  afterEach(() => vi.useRealTimers());

  it("deja pasar hasta el máximo y luego responde 429 con el mensaje", async () => {
    const app = mini();
    expect((await request(app).post("/ip")).status).toBe(204);
    expect((await request(app).post("/ip")).status).toBe(204);
    const res = await request(app).post("/ip");
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: "Para" });
  });

  it("al pasar la ventana vuelve a dejar pasar", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = mini();
    await request(app).post("/ip");
    await request(app).post("/ip");
    expect((await request(app).post("/ip")).status).toBe(429);
    vi.setSystemTime(Date.now() + 60_000);
    expect((await request(app).post("/ip")).status).toBe(204);
  });

  it("con 10 000 claves guardadas libera las vencidas y, si no alcanza, la más antigua", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const mw = limitar({ max: 1, ventanaMs: 60_000, mensaje: "Para" });
    const pedir = (ip: string) => {
      const next = vi.fn();
      mw({ ip } as express.Request, {} as express.Response, next);
      return next.mock.calls[0]?.[0] === undefined; // pasó
    };
    for (let i = 0; i < 10_000; i++) pedir(`v${i}`);
    vi.setSystemTime(Date.now() + 60_000); // todas vencen
    for (let i = 0; i < 10_000; i++) pedir(`n${i}`); // la primera nueva purga las vencidas
    expect(pedir("n0")).toBe(false); // la nueva sigue contada
    pedir("extra"); // tope sin vencidas: sale la más antigua (n0)
    expect(pedir("n0")).toBe(true);
  });

  it("con una clave propia cuenta por esa clave", async () => {
    const app = mini();
    expect((await request(app).post("/clave").send({ k: "a" })).status).toBe(204);
    expect((await request(app).post("/clave").send({ k: "a" })).status).toBe(429);
    expect((await request(app).post("/clave").send({ k: "b" })).status).toBe(204);
  });
});

describe("límites en /auth", () => {
  const app = createApp();
  beforeEach(() => vi.mocked(enviarCorreo).mockResolvedValue(undefined));

  it("recuperar: 3 por correo y 5 por IP cada 15 minutos, exista o no la cuenta", async () => {
    const recuperar = (email: string) => request(app).post("/auth/recuperar").send({ email });
    for (let i = 0; i < 3; i++) expect((await recuperar("nadie@x.do")).status).toBe(204);
    expect((await recuperar("NADIE@x.do")).status).toBe(429); // mismo correo en otra capitalización
    expect((await recuperar("  nadie@x.do ")).status).toBe(429); // y con espacios alrededor
    expect((await recuperar("otro@x.do")).status).toBe(204);
    expect((await recuperar("otro2@x.do")).status).toBe(429); // 5 desde la misma IP
  });

  it("registro: 10 por IP cada hora (aunque los datos sean inválidos)", async () => {
    for (let i = 0; i < 10; i++) expect((await request(app).post("/auth/registro/empresa").send({})).status).toBe(400);
    const res = await request(app).post("/auth/registro/transportista").send({});
    expect(res.status).toBe(429);
    expect((res.body as { error: string }).error).toMatch(/registros/);
  });

  it("login: 100 por IP cada 15 minutos, aunque cada intento use otro correo", async () => {
    // Cuerpo vacío (400): cuenta igual porque el límite va antes de validar, y no espera a bcrypt.
    for (let i = 0; i < 100; i++) expect((await request(app).post("/auth/login").send({})).status).toBe(400);
    expect((await request(app).post("/auth/login").send({ email: "u@x.do", password: "x" })).status).toBe(429);
  });
});
