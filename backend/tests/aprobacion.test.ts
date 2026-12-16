import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const ASUNTO_OK = "Tu cuenta de transportista fue aprobada";
const ASUNTO_NO = "Tu cuenta de transportista no fue aprobada";

beforeEach(() => {
  vi.mocked(enviarCorreo).mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const revisarEn = (a: Express) => (token: string, id: number | string, cuerpo: object) =>
  request(a).patch(`/admin/transportistas/${id}`).set(auth(token)).send(cuerpo);
const revisar = revisarEn(app);

async function pendiente() {
  const t = await crearTransportista(app, { aprobado: false });
  const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
  return { ...t, ap };
}

describe("aprobación de transportistas", () => {
  it("lista PENDIENTES y al aprobar sus camiones entran a la consolidación", async () => {
    const { token: at, ap, transportistaId } = await pendiente();
    await crearCamion(app, at);
    await prisma.conductor.create({ data: { transportistaId, nombre: "C", cedula: "K1", licencia: "L" } }); // la consolidación necesita conductor
    const l = await request(app).get("/admin/transportistas?estado=PENDIENTE").set(auth(ap));
    expect(l.body).toEqual([expect.objectContaining({ id: transportistaId, estado: "PENDIENTE", camiones: 1 })]);
    const cliente = await crearEmpresa(app);
    const post = () => request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
    expect((await post()).status).toBe(409);
    expect((await revisar(ap, transportistaId, { estado: "APROBADO" })).status).toBe(204);
    expect(vi.mocked(enviarCorreo).mock.lastCall![0].asunto).toBe(ASUNTO_OK);
    expect((await post()).status).toBe(201);
  });

  it("rechazar envía el correo de rechazo y no habilita camiones", async () => {
    const { token: at, ap, transportistaId } = await pendiente();
    await crearCamion(app, at);
    expect((await revisar(ap, transportistaId, { estado: "RECHAZADO" })).status).toBe(204);
    const c = vi.mocked(enviarCorreo).mock.lastCall![0];
    expect(c.asunto).toBe(ASUNTO_NO);
    expect(c.texto).toContain("@");
    expect((await prisma.transportista.findUniqueOrThrow({ where: { id: transportistaId } })).estado).toBe("RECHAZADO");
    const cliente = await crearEmpresa(app);
    expect((await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido())).status).toBe(409);
  });

  it("otro rol → 403; estado inválido → 400; id inexistente → 404; id inválido → 400", async () => {
    const { token: at, ap, transportistaId } = await pendiente();
    expect((await revisar(at, transportistaId, { estado: "APROBADO" })).status).toBe(403);
    expect((await request(app).get("/admin/transportistas").set(auth(at))).status).toBe(403);
    expect((await revisar(ap, transportistaId, { estado: "PENDIENTE" })).status).toBe(400);
    expect((await revisar(ap, "abc", { estado: "APROBADO" })).status).toBe(400);
    expect((await revisar(ap, transportistaId + 99999, { estado: "APROBADO" })).status).toBe(404);
    expect((await request(app).get("/admin/transportistas?estado=XYZ").set(auth(ap))).status).toBe(400);
  });

  it("SMTP caído al aprobar → 204 igual y queda APROBADO", async () => {
    const { ap, transportistaId } = await pendiente();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("SMTP down"));
    expect((await revisar(ap, transportistaId, { estado: "APROBADO" })).status).toBe(204);
    expect(log).toHaveBeenCalled();
    expect((await prisma.transportista.findUniqueOrThrow({ where: { id: transportistaId } })).estado).toBe("APROBADO");
    vi.mocked(enviarCorreo).mockResolvedValue(undefined);
  });

  it("una segunda revisión → 409", async () => {
    const { ap, transportistaId } = await pendiente();
    expect((await revisar(ap, transportistaId, { estado: "RECHAZADO" })).status).toBe(204);
    const r = await revisar(ap, transportistaId, { estado: "APROBADO" });
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toBe("El transportista ya fue revisado");
  });

  it("destinatarios sin duplicados: correo de la empresa y admins", async () => {
    const { ap, transportistaId } = await pendiente();
    const admin = await prisma.usuarioTransportista.findFirstOrThrow({ where: { transportistaId } });
    await prisma.transportista.update({ where: { id: transportistaId }, data: { correo: admin.correo } });
    await revisar(ap, transportistaId, { estado: "APROBADO" });
    expect(vi.mocked(enviarCorreo).mock.calls.map((c) => c[0].para)).toEqual([admin.correo]);
  });

  it("también funciona con NODE_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const prod = createApp();
    const { ap, transportistaId } = await pendiente();
    expect((await request(prod).get("/admin/transportistas").set(auth(ap))).status).toBe(200);
    expect((await revisarEn(prod)(ap, transportistaId, { estado: "APROBADO" })).status).toBe(204);
  });
});

describe("suspensión de transportistas", () => {
  const suspender = (token: string, id: number, suspendido: boolean) =>
    request(app).patch(`/admin/transportistas/${id}/suspension`).set(auth(token)).send({ suspendido });

  async function aprobadoConCamion() {
    const t = await crearTransportista(app);
    await crearCamion(app, t.token);
    const conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
    return { ...t, conductor: conductor.token, ap };
  }

  it("suspendido: sus camiones no reciben rutas y sus usuarios quedan fuera; reactivado vuelve todo", async () => {
    const { token: at, transportistaId, conductor, ap } = await aprobadoConCamion();
    expect((await request(app).get("/perfil").set(auth(at))).status).toBe(200);
    expect((await suspender(ap, transportistaId, true)).status).toBe(204);
    expect(vi.mocked(enviarCorreo).mock.lastCall![0].asunto).toBe("Tu cuenta de transportista fue suspendida");
    expect((await request(app).get("/perfil").set(auth(at))).status).toBe(401);
    expect((await request(app).get("/perfil").set(auth(conductor))).status).toBe(401);
    const lista = await request(app).get("/admin/transportistas?estado=SUSPENDIDO").set(auth(ap));
    expect(lista.body).toEqual([expect.objectContaining({ id: transportistaId, estado: "SUSPENDIDO" })]);
    const cliente = await crearEmpresa(app);
    const post = () => request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
    expect((await post()).status).toBe(409);

    expect((await suspender(ap, transportistaId, false)).status).toBe(204);
    expect(vi.mocked(enviarCorreo).mock.lastCall![0].asunto).toBe("Tu cuenta de transportista fue reactivada");
    expect((await request(app).get("/perfil").set(auth(at))).status).toBe(200);
    expect((await post()).status).toBe(201);
  });

  it("con rutas sin completar no se suspende (409) y sigue aprobado", async () => {
    const { transportistaId, ap } = await aprobadoConCamion();
    const cliente = await crearEmpresa(app);
    expect((await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido())).status).toBe(201);
    const r = await suspender(ap, transportistaId, true);
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toMatch(/rutas sin completar/);
    expect((await prisma.transportista.findUniqueOrThrow({ where: { id: transportistaId } })).estado).toBe("APROBADO");
  });

  it("solo se suspende un aprobado y solo se reactiva un suspendido; 404, 400 y 403", async () => {
    const { token: at, ap, transportistaId } = await pendiente();
    expect((await suspender(ap, transportistaId, true)).status).toBe(409);
    await prisma.transportista.update({ where: { id: transportistaId }, data: { estado: "APROBADO" } });
    expect((await suspender(ap, transportistaId, false)).status).toBe(409);
    expect((await suspender(ap, 999_999, true)).status).toBe(404);
    const malo = await request(app).patch(`/admin/transportistas/${transportistaId}/suspension`).set(auth(ap)).send({ suspendido: "si" });
    expect(malo.status).toBe(400);
    expect((await suspender(at, transportistaId, true)).status).toBe(403);
  });
});

describe("usuarios de un transportista", () => {
  it("la plataforma ve su administrador y sus conductores; 404 si no existe, 403 a otro rol", async () => {
    const t = await crearTransportista(app);
    await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
    const ver = (token: string, id: number) => request(app).get(`/admin/transportistas/${id}/usuarios`).set(auth(token));
    const r = await ver(ap, t.transportistaId);
    expect(r.status).toBe(200);
    expect((r.body as { rol: string; activo: boolean }[]).map((u) => [u.rol, u.activo])).toEqual([["ADMIN_TRANSPORTISTA", true], ["CONDUCTOR", true]]);
    expect((await ver(ap, 999_999)).status).toBe(404);
    expect((await ver(t.token, t.transportistaId)).status).toBe(403);
  });

  it("la plataforma ve sus camiones; 404 si no existe, 403 a otro rol", async () => {
    const t = await crearTransportista(app);
    const c = await crearCamion(app, t.token);
    const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
    const ver = (token: string, id: number) => request(app).get(`/admin/transportistas/${id}/camiones`).set(auth(token));
    const r = await ver(ap, t.transportistaId);
    expect(r.status).toBe(200);
    expect(r.body).toEqual([expect.objectContaining({ placa: c.placa, capacidadPesoKg: expect.any(Number) as number, costoPorKm: expect.any(Number) as number })]);
    expect((await ver(ap, 999_999)).status).toBe(404);
    expect((await ver(t.token, t.transportistaId)).status).toBe(403);
  });

  const activar = (token: string, ids: [number, number], activo: boolean) =>
    request(app).patch(`/admin/transportistas/${ids[0]}/usuarios/${ids[1]}`).set(auth(token)).send({ activo });

  it("la plataforma bloquea a un conductor: queda fuera, no recibe rutas y su transportista no puede reactivarlo", async () => {
    const t = await crearTransportista(app);
    const c = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { conductorId } = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: c.id } });
    const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
    expect((await activar(ap, [t.transportistaId, c.id], false)).status).toBe(204);
    expect((await request(app).get("/perfil").set(auth(c.token))).status).toBe(401);
    const usuarios = await request(app).get(`/admin/transportistas/${t.transportistaId}/usuarios`).set(auth(ap));
    expect((usuarios.body as { id: number; bloqueado: boolean }[]).find((u) => u.id === c.id)?.bloqueado).toBe(true);
    const propio = await request(app).patch(`/conductores/${conductorId}`).set(auth(t.token)).send({ activo: true });
    expect(propio.status).toBe(409);
    expect((await activar(ap, [t.transportistaId, c.id], true)).status).toBe(204);
    expect((await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: c.id } })).estado).toBe("ACTIVO");
  });

  it("no bloquea a un conductor con rutas sin completar; usuario de otro transportista → 404", async () => {
    const t = await crearTransportista(app);
    await crearCamion(app, t.token);
    const c = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
    const cliente = await crearEmpresa(app);
    expect((await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido())).status).toBe(201);
    const r = await activar(ap, [t.transportistaId, c.id], false);
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toMatch(/rutas sin completar/);
    const otro = await crearTransportista(app);
    expect((await activar(ap, [otro.transportistaId, c.id], false)).status).toBe(404);
  });
});
