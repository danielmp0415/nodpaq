import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { config } from "../src/config.js";
import { manejadorErrores } from "../src/http/errores.js";
import { requireAuth } from "../src/http/autenticacion.js";
import { auth, crearEmpresa, crearTransportista, crearUsuario, datosEmpresa, datosTransportista } from "./helpers.js";

const app = createApp();
const registrar = (ruta: string, datos: object) => request(app).post(`/auth/registro/${ruta}`).send(datos);
const login = (email: string, password: string) => request(app).post("/auth/login").send({ email, password });

describe("registro", () => {
  it("empresa: crea cliente, sucursal principal y usuario; guarda hash y permite login", async () => {
    const d = datosEmpresa();
    const r = await registrar("empresa", d);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ rol: "ADMIN_CLIENTE", token: expect.any(String) as string });
    const u = await prisma.usuarioCliente.findUniqueOrThrow({
      where: { correo: d.email },
      include: { empresa: { include: { sucursales: true } }, tipoUsuario: true },
    });
    expect(u.clave).not.toBe(d.password);
    expect(u.usuario).toBe(d.email);
    expect(u.tipoUsuario.nombre).toBe("Cliente Administrador");
    expect(u.empresa.sucursales).toHaveLength(1);
    expect(u.empresa.sucursales[0]).toMatchObject({ nombre: "Principal", esPrincipal: true, id: u.sucursalId });
    const l = await login(d.email, d.password);
    expect(l.status).toBe(200);
    expect(l.body).toMatchObject({ rol: "ADMIN_CLIENTE", token: expect.any(String) as string });
  });

  it("transportista: 201 ADMIN_TRANSPORTISTA y queda PENDIENTE", async () => {
    const d = datosTransportista();
    const r = await registrar("transportista", d);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ rol: "ADMIN_TRANSPORTISTA" });
    const u = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { correo: d.email }, include: { transportista: true } });
    expect(u.transportista.estado).toBe("PENDIENTE");
    expect(u.conductorId).toBeNull();
  });

  it("email duplicado → 409", async () => {
    const d = datosEmpresa();
    expect((await registrar("empresa", d)).status).toBe(201);
    const r = await registrar("empresa", datosEmpresa({ email: d.email }));
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "El email ya está registrado" });
  });

  it("email duplicado en otra tabla de usuarios → 409", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const r = await registrar("transportista", datosTransportista({ email: d.email }));
    expect(r.status).toBe(409);
  });

  it("RNC duplicado → 409 y no deja datos a medias", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const r = await registrar("empresa", datosEmpresa({ rnc: d.rnc }));
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "El RNC ya está registrado" });
    expect(await prisma.empresa.count()).toBe(1);
  });

  it("carrera de email: P2002 en la tabla de usuarios → 409", async () => {
    const d = datosTransportista();
    const [a, b] = await Promise.all([registrar("transportista", d), registrar("transportista", { ...d, rnc: "99999999999" })]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  it("password < 8 caracteres → 400", async () => {
    const r = await registrar("empresa", datosEmpresa({ password: "corta" }));
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ error: "Datos inválidos" });
  });
});

describe("login", () => {
  it("clave errónea, email inexistente o usuario INACTIVO → 401 con el mismo mensaje", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const mala = await login(d.email, "incorrecta1");
    const nadie = await login("nadie@x.do", "secreta123");
    await prisma.usuarioCliente.update({ where: { correo: d.email }, data: { estado: "INACTIVO" } });
    const inactivo = await login(d.email, d.password);
    for (const r of [mala, nadie, inactivo]) {
      expect(r.status).toBe(401);
      expect(r.body).toEqual({ error: "Credenciales inválidas" });
    }
  });

  it("usuario creado como por SQL (hash bcrypt insertado directo) puede iniciar sesión", async () => {
    // pgcrypto no está habilitado en el esquema: se inserta un hash de bcryptjs por SQL.
    const hash = await bcrypt.hash("demo1234", 10);
    await prisma.$executeRaw`
      INSERT INTO usuario_admin (id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema,
        usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema)
      VALUES (1, 'Admin', 'admin@demo.do', 'admin@demo.do', ${hash}, 'ACTIVO')`;
    const r = await login("admin@demo.do", "demo1234");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ rol: "ADMIN_PLATAFORMA" });
  });
});

describe("requireAuth", () => {
  const prot = express();
  prot.get("/x", requireAuth("ADMIN_TRANSPORTISTA", "CONDUCTOR"), (req, res) => {
    res.json({ id: req.usuario.id });
  });
  prot.get("/cualquiera", requireAuth(), (_req, res) => {
    res.json({ ok: true });
  });
  prot.use(manejadorErrores);

  it("sin token 401, token basura 401, rol equivocado 403, roles permitidos 200", async () => {
    const { clienteId } = await crearEmpresa(app);
    const cliente = await crearUsuario("CLIENTE", { clienteId });
    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await request(prot).get("/x")).body).toEqual({ error: "No autenticado" });
    expect((await request(prot).get("/x").set(auth("basura"))).status).toBe(401);
    const r = await request(prot).get("/x").set(auth(cliente.token));
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ error: "No autorizado" });
    expect((await request(prot).get("/cualquiera").set(auth(admin.token))).status).toBe(200);
  });

  it("acepta cualquiera de los roles listados", async () => {
    const { token } = await crearTransportista(app);
    const r = await request(prot).get("/x").set(auth(token));
    expect(r.status).toBe(200);
  });

  it("token con `proposito` (desafío 2FA) → 401", async () => {
    const desafio = jwt.sign({ id: 1, rol: "ADMIN_PLATAFORMA", proposito: "2fa" }, config.jwtSecret, { expiresIn: "10m" });
    const r = await request(prot).get("/cualquiera").set(auth(desafio));
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: "No autenticado" });
  });
});
