import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { auth, crearUsuario, datosEmpresa } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Empresa = { id: number; nombre: string; estado: string; usuarios: number; sucursales: number };
type Usuario = { id: number; email: string; activo: boolean; bloqueado: boolean; rol: string; sucursal: string | null };

let ap: string;
let empresa: { id: number; token: string; email: string };
beforeEach(async () => {
  ap = (await crearUsuario("ADMIN_PLATAFORMA")).token;
  const d = datosEmpresa();
  const r = await request(app).post("/auth/registro/empresa").send(d).expect(201);
  const token = /sesion(?:_\d+)?=([^;]+)/.exec(r.headers["set-cookie"]?.[0] ?? "")?.[1] ?? "";
  const u = await prisma.usuarioCliente.findUniqueOrThrow({ where: { correo: d.email } });
  empresa = { id: u.empresaId, token, email: d.email };
});

const get = (url: string, token = ap) => request(app).get(url).set(auth(token));
const patch = (url: string, cuerpo: object, token = ap) => request(app).patch(url).set(auth(token)).send(cuerpo);
const login = () => request(app).post("/auth/login").send({ email: empresa.email, password: "secreta123" });
const perfil = () => get("/perfil", empresa.token);

describe("/admin/empresas", () => {
  it("las sucursales de una empresa; 404 si no existe", async () => {
    const r = await get(`/admin/empresas/${empresa.id}/sucursales`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual([expect.objectContaining({ esPrincipal: true, pedidosMes: 0 })]);
    expect((await get("/admin/empresas/999999/sucursales")).status).toBe(404);
    expect((await get(`/admin/empresas/${empresa.id}/sucursales`, empresa.token)).status).toBe(403);
  });

  it("lista las empresas con sus usuarios y sucursales, y los usuarios de una", async () => {
    const lista = (await get("/admin/empresas").expect(200)).body as Empresa[];
    expect(lista).toEqual([expect.objectContaining({ id: empresa.id, estado: "ACTIVO", usuarios: 1, sucursales: 1 })]);
    const usuarios = (await get(`/admin/empresas/${empresa.id}/usuarios`).expect(200)).body as Usuario[];
    expect(usuarios).toEqual([expect.objectContaining({ email: empresa.email, activo: true, bloqueado: false, rol: "ADMIN_CLIENTE", sucursal: "Principal" })]);
    expect((await get("/admin/empresas/999999/usuarios")).status).toBe(404);
  });

  it("suspender deja fuera a sus usuarios al instante; reactivar los devuelve como estaban", async () => {
    expect((await perfil()).status).toBe(200);
    await patch(`/admin/empresas/${empresa.id}`, { estado: "SUSPENDIDA" }).expect(204);
    expect((await perfil()).status).toBe(401);
    expect((await login()).status).toBe(401);
    expect(((await get("/admin/empresas")).body as Empresa[])[0].estado).toBe("SUSPENDIDA");
    await patch(`/admin/empresas/${empresa.id}`, { estado: "ACTIVO" }).expect(204);
    expect((await perfil()).status).toBe(200); // el token sigue valiendo: suspender no revoca las sesiones de cada usuario
    expect((await login()).status).toBe(200);
  });

  it("un usuario desactivado sigue inactivo aunque la empresa se suspenda y se reactive; activarlo lo devuelve sin sus tokens viejos", async () => {
    const [u] = (await get(`/admin/empresas/${empresa.id}/usuarios`)).body as Usuario[];
    await patch(`/admin/empresas/${empresa.id}/usuarios/${u.id}`, { activo: false }).expect(204);
    expect((await perfil()).status).toBe(401);
    await patch(`/admin/empresas/${empresa.id}`, { estado: "SUSPENDIDA" }).expect(204);
    await patch(`/admin/empresas/${empresa.id}`, { estado: "ACTIVO" }).expect(204);
    expect((await login()).status).toBe(401);
    await patch(`/admin/empresas/${empresa.id}/usuarios/${u.id}`, { activo: true }).expect(204);
    expect((await login()).status).toBe(200);
    expect((await perfil()).status).toBe(401); // el token de antes de desactivarlo ya no vale
  });

  it("un usuario de sucursal bloqueado por la plataforma no lo puede reactivar el admin de su empresa", async () => {
    const op = (await request(app).post("/operadores").set(auth(empresa.token))
      .send({ nombre: "Rosa", email: "rosa@ozama.do", sucursalId: (await prisma.sucursal.findFirstOrThrow({ where: { empresaId: empresa.id } })).id }).expect(201)).body as { id: number };
    await patch(`/admin/empresas/${empresa.id}/usuarios/${op.id}`, { activo: false }).expect(204);
    const usuarios = (await get(`/admin/empresas/${empresa.id}/usuarios`)).body as Usuario[];
    expect(usuarios.find((u) => u.id === op.id)).toMatchObject({ activo: false, bloqueado: true });
    const r = await patch(`/operadores/${op.id}`, { activo: true }, empresa.token);
    expect(r.status).toBe(409);
    expect((await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: op.id } })).estado).toBe("BLOQUEADO");
    await patch(`/admin/empresas/${empresa.id}/usuarios/${op.id}`, { activo: true }).expect(204);
    expect((await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: op.id } })).estado).toBe("ACTIVO");
  });

  it("valida: usuario de otra empresa → 404, estado o cuerpo inválido → 400; solo la plataforma → 403", async () => {
    const otra = await request(app).post("/auth/registro/empresa").send(datosEmpresa()).expect(201);
    const ajeno = await prisma.usuarioCliente.findFirstOrThrow({ where: { empresaId: { not: empresa.id } } });
    expect((await patch(`/admin/empresas/${empresa.id}/usuarios/${ajeno.id}`, { activo: false })).status).toBe(404);
    expect((await patch(`/admin/empresas/${empresa.id}`, { estado: "INACTIVO" })).status).toBe(400);
    expect((await patch(`/admin/empresas/${empresa.id}`, { estado: "ACTIVO", extra: 1 })).status).toBe(400);
    expect((await patch("/admin/empresas/999999", { estado: "ACTIVO" })).status).toBe(404);
    expect((await get("/admin/empresas", empresa.token)).status).toBe(403);
    expect(otra.status).toBe(201);
  });
});
