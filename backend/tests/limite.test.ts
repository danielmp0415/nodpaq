import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { manejadorErrores } from "../src/http/errores.js";
import { prisma } from "../src/db.js";
import { limitar, limpiarLimites } from "../src/http/limite.js";
import { enviarCorreo } from "../src/lib/correo.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const mini = () => {
  const app = express();
  app.use(express.json());
  app.post("/ip", limitar({ nombre: "prueba-ip", max: 2, ventanaMs: 60_000, mensaje: "Para" }), (_req, res) => void res.status(204).end());
  app.post("/clave", limitar({ nombre: "prueba-clave", max: 1, ventanaMs: 60_000, mensaje: "Para", clave: (req) => String((req.body as { k?: string }).k) }), (_req, res) => void res.status(204).end());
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

  it("detrás de un proxy cuenta por la IP del cliente, y no acepta una inventada", async () => {
    const app = createApp();
    const pedir = (ip: string, i: number) => request(app).post("/auth/recuperar").set("X-Forwarded-For", `198.51.100.${i}, ${ip}`).send({ email: `nadie${i}@x.do` });
    for (let i = 0; i < 5; i++) expect((await pedir("203.0.113.1", i)).status).not.toBe(429);
    expect((await pedir("203.0.113.1", 5)).status).toBe(429);
    expect((await pedir("203.0.113.2", 6)).status).not.toBe(429);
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

  it("los contadores sobreviven a un reinicio del backend (están en la base de datos)", async () => {
    await request(mini()).post("/ip");
    await request(mini()).post("/ip");
    expect((await request(mini()).post("/ip")).status).toBe(429); // cada mini() es un backend recién arrancado
  });

  it("los vencidos se borran con la limpieza", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await request(mini()).post("/ip");
    vi.setSystemTime(Date.now() + 25 * 60 * 60_000);
    await limpiarLimites(new Date());
    expect(await prisma.$queryRaw<unknown[]>`SELECT 1 FROM limite_peticion`).toEqual([]);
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
    expect((await recuperar("  NADIE@x.do ")).status).toBe(429); // mismo correo con otra capitalización y espacios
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
