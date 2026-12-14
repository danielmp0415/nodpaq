import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { HASH_FALSO } from "../src/core/auth/auth.service.js";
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

  it.each([
    ["empresa", datosEmpresa],
    ["transportista", datosTransportista],
  ] as const)("%s: sin aceptar los términos responde 400 y no crea la cuenta", async (ruta, datos) => {
    for (const aceptaTerminos of [false, undefined]) {
      const d = datos({ aceptaTerminos });
      expect((await registrar(ruta, d)).status).toBe(400);
      expect(await prisma.usuarioCliente.count({ where: { correo: d.email } })).toBe(0);
      expect(await prisma.usuarioTransportista.count({ where: { correo: d.email } })).toBe(0);
    }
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
  it("clave errónea, email inexistente o usuario no ACTIVO (INACTIVO, SUSPENDIDO) → 401 con el mismo mensaje", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const mala = await login(d.email, "incorrecta1");
    const nadie = await login("nadie@x.do", "secreta123");
    await prisma.usuarioCliente.update({ where: { correo: d.email }, data: { estado: "INACTIVO" } });
    const inactivo = await login(d.email, d.password);
    await prisma.usuarioCliente.update({ where: { correo: d.email }, data: { estado: "SUSPENDIDO" } });
    const suspendido = await login(d.email, d.password);
    for (const r of [mala, nadie, inactivo, suspendido]) {
      expect(r.status).toBe(401);
      expect(r.body).toEqual({ error: "Credenciales inválidas" });
    }
  });

  it("tras 5 claves erróneas el correo queda bloqueado (429) aunque la sexta sea la buena; un acierto antes reinicia la cuenta", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    for (let i = 0; i < 4; i++) expect((await login(d.email, "incorrecta1")).status).toBe(401);
    expect((await login(d.email, d.password)).status).toBe(200);
    for (let i = 0; i < 5; i++) expect((await login(d.email, "incorrecta1")).status).toBe(401);
    const bloqueado = await login(d.email, d.password);
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body).toEqual({ error: "Demasiados intentos fallidos; espera 15 minutos" });
    // En la base de datos: el bloqueo sigue aunque el backend se reinicie.
    const claves = await prisma.$queryRaw<{ clave_limite: string }[]>`SELECT clave_limite FROM limite_peticion`;
    expect(claves.map((f) => f.clave_limite)).toContain(`login-fallido:${d.email.toLowerCase()}`);
  });

  it("también entra con el nombre de usuario, sin importar mayúsculas, y comparte el bloqueo con el correo", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const usuario = `u${d.rnc}`;
    await prisma.usuarioCliente.update({ where: { correo: d.email }, data: { usuario } });
    expect((await login(usuario.toUpperCase(), d.password)).body).toMatchObject({ rol: "ADMIN_CLIENTE" });
    for (let i = 0; i < 3; i++) expect((await login(usuario, "incorrecta1")).status).toBe(401);
    for (let i = 0; i < 2; i++) expect((await login(d.email, "incorrecta1")).status).toBe(401);
    expect((await login(usuario, d.password)).status).toBe(429);
    expect((await login(d.email, d.password)).status).toBe(429);
  });

  it("10 claves erróneas en paralelo no se saltan el tope de 5", async () => {
    const d = datosEmpresa();
    await registrar("empresa", d);
    const r = await Promise.all(Array.from({ length: 10 }, () => login(d.email, "incorrecta1")));
    expect(r.map((x) => x.status).sort()).toEqual([401, 401, 401, 401, 401, 429, 429, 429, 429, 429]);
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

  it("revoca: versión distinta, usuario inactivo o inexistente → 401", async () => {
    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    const ok = () => request(prot).get("/cualquiera").set(auth(admin.token));
    expect((await ok()).status).toBe(200);
    await prisma.usuarioAdmin.update({ where: { id: admin.id }, data: { estado: "SUSPENDIDO" } });
    expect((await ok()).status).toBe(401);
    await prisma.usuarioAdmin.update({ where: { id: admin.id }, data: { estado: "ACTIVO", versionSesion: { increment: 1 } } });
    expect((await ok()).status).toBe(401);
    await prisma.usuarioAdmin.delete({ where: { id: admin.id } });
    expect((await ok()).status).toBe(401);
  });

  it("SEC-08: rechaza sin firma, vencido, otro algoritmo y payload malformado", async () => {
    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    const base = { id: admin.id, tabla: "admin", rol: "ADMIN_PLATAFORMA", version: 0, clienteId: null, sucursalId: null, transportistaId: null, conductorId: null };
    const firmar = (p: object, algorithm: jwt.Algorithm = "HS256") => jwt.sign(p, config.jwtSecret, { algorithm });
    const status = async (t: string) => (await request(prot).get("/cualquiera").set(auth(t))).status;
    expect(await status(firmar(base))).toBe(200);
    expect(await status(firmar(base, "HS512"))).toBe(401);
    expect(await status(jwt.sign(base, "", { algorithm: "none" }))).toBe(401);
    expect(await status(firmar({ ...base, exp: Math.floor(Date.now() / 1000) - 1 }))).toBe(401);
    expect(await status(firmar(base).replace(/\.[^.]+$/, ".firma-falsa"))).toBe(401);
    expect(await status(firmar({ ...base, version: "0" }))).toBe(401);
    expect(await status(firmar({ ...base, tabla: "otra" }))).toBe(401);
    expect(await status(firmar({ ...base, rol: "ROOT" }))).toBe(401);
    expect(await status(firmar({ ...base, id: "1" }))).toBe(401);
  });
});

const correoDe = async (rol: string, id: number) => {
  const where = { id };
  const select = { correo: true };
  if (rol === "ADMIN_PLATAFORMA") return prisma.usuarioAdmin.findUniqueOrThrow({ where, select });
  if (rol === "CLIENTE" || rol === "ADMIN_CLIENTE") return prisma.usuarioCliente.findUniqueOrThrow({ where, select });
  return prisma.usuarioTransportista.findUniqueOrThrow({ where, select });
};

describe("validación de límites y helpers", () => {
  it("campos más largos que su columna o password > 72 → 400, no 500", async () => {
    const largo = "a".repeat(51);
    const casos = [
      datosEmpresa({ email: `${"a".repeat(42)}@ozama.do` }),
      datosEmpresa({ nombreUsuario: "n".repeat(101) }),
      datosEmpresa({ password: "p".repeat(73) }),
      datosEmpresa({ rnc: "1".repeat(12) }),
      datosEmpresa({ razonSocial: largo.repeat(4) }),
      datosEmpresa({ sucursal: { nombre: "P", provincia: largo.repeat(2), direccion: "d" } }),
    ];
    for (const c of casos) expect((await registrar("empresa", c)).status).toBe(400);
    expect((await registrar("transportista", datosTransportista({ direccion: "d".repeat(201) }))).status).toBe(400);
  });

  it("el hash falso es un bcrypt válido de 60 caracteres (login de correo desconocido hace compare completo)", () => {
    expect(HASH_FALSO).toHaveLength(60);
    expect(bcrypt.getRounds(HASH_FALSO)).toBe(10);
  });

  it("crearUsuario deja cada rol con su tabla y tipo (el login devuelve ese rol)", async () => {
    const { clienteId, sucursalId } = await crearEmpresa(app);
    const { transportistaId } = await crearTransportista(app);
    const roles = ["ADMIN_PLATAFORMA", "ADMIN_CLIENTE", "CLIENTE", "ADMIN_TRANSPORTISTA", "CONDUCTOR"] as const;
    for (const rol of roles) {
      const { id } = await crearUsuario(rol, { clienteId, sucursalId, transportistaId });
      const u = await correoDe(rol, id);
      expect((await login(u.correo, "secreta123")).body).toMatchObject({ rol });
    }
  });

  it("crearEmpresa lanza si el registro falla", async () => {
    await expect(crearEmpresa(app, { password: "x" })).rejects.toThrow("Registro falló (400)");
  });
});
