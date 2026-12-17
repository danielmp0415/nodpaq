import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { corteDe, parsearFecha } from "../src/lib/fechas.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRutasVencidas } from "../src/ruteo/cierre.service.js";
import { enviarNotificacionesPendientes } from "../src/notificaciones/notificaciones.service.js";
import { seguimientoPublico } from "../src/core/seguimiento/seguimiento-publico.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const F = parsearFecha(fechaEnDias(2));
const diaAntes = new Date(F.getUTCFullYear(), F.getUTCMonth(), F.getUTCDate() - 1, 19);
const destinatario = { nombre: "Luis Gómez", telefono: "8095550199", correo: "luis@ejemplo.com" };
let cliente: Awaited<ReturnType<typeof crearEmpresa>>;

beforeEach(async () => {
  vi.mocked(enviarCorreo).mockClear();
  cliente = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token, { capacidadPesoKg: 10000 });
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "K1", licencia: "L" } });
});

async function pedidoCerrado(extra: Record<string, unknown> = { destinatario }): Promise<number> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  expect(r.status).toBe(201);
  expect(await cerrarRutasVencidas(corteDe(F))).toBe(1);
  return (r.body as { pedido: { id: number } }).pedido.id;
}

/** Envía los recordatorios y devuelve el token del enlace que recibió el destinatario. */
async function tokenEnviado(): Promise<string> {
  await enviarNotificacionesPendientes(diaAntes);
  const correo = vi.mocked(enviarCorreo).mock.calls.find(([c]) => c.para === destinatario.correo)?.[0];
  const token = /\/seguimiento\/([\w-]+)/.exec(correo?.texto ?? "")?.[1];
  if (!token) throw new Error("El destinatario no recibió el enlace");
  return token;
}

describe("aviso al destinatario", () => {
  it("con correo, el recordatorio también le llega con el código de entrega, la hora estimada y el enlace", async () => {
    const id = await pedidoCerrado();
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 1, fallidas: 0 });
    expect(enviarCorreo).toHaveBeenCalledTimes(2);
    const correo = vi.mocked(enviarCorreo).mock.calls.find(([c]) => c.para === destinatario.correo)![0];
    const entrega = await prisma.paradaRuta.findFirstOrThrow({ where: { pedidoId: id, tipo: "ENTREGA" } });
    const hora = new Intl.DateTimeFormat("es-DO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santo_Domingo" }).format(entrega.horaEstimada!);
    expect(correo.asunto).toContain(`PED-${String(id).padStart(4, "0")}`);
    expect(correo.texto).toContain(codigoEntrega(id));
    expect(correo.texto).toContain(hora);
    expect(correo.texto).toMatch(/\/seguimiento\/[\w-]{43}/);
    // El token no se guarda tal cual.
    const token = /\/seguimiento\/([\w-]+)/.exec(correo.texto)![1];
    const fila = await prisma.pedido.findUniqueOrThrow({ where: { id } });
    expect(fila.seguimientoHash).toMatch(/^[0-9a-f]{64}$/);
    expect(fila.seguimientoHash).not.toContain(token);
  });

  it("sin correo del destinatario solo se avisa a quien creó el pedido", async () => {
    await pedidoCerrado({});
    await enviarNotificacionesPendientes(diaAntes);
    expect(enviarCorreo).toHaveBeenCalledTimes(1);
  });
});

describe("GET /publico/seguimiento/:token", () => {
  it("muestra estado, empresa y hora de entrega, sin precio, código de entrega ni paradas", async () => {
    const id = await pedidoCerrado();
    const r = await request(app).get(`/publico/seguimiento/${await tokenEnviado()}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ codigo: `PED-${String(id).padStart(4, "0")}`, estado: "PROGRAMADO", empresa: expect.any(String) as string, posicion: null });
    expect((r.body as { horaEstimadaEntrega: string }).horaEstimadaEntrega).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(r.body).toMatchObject({ ventanaEntrega: null });
    const texto = JSON.stringify(r.body);
    for (const prohibido of ["precio", "codigoEntrega", "paradas", codigoEntrega(id), "direccion"]) expect(texto).not.toContain(prohibido);
  });

  it("token inválido → 404", async () => {
    await pedidoCerrado();
    await tokenEnviado();
    expect((await request(app).get(`/publico/seguimiento/${"x".repeat(43)}`)).status).toBe(404);
  });

  it("vence 24 h después de la entrega", async () => {
    const id = await pedidoCerrado();
    const token = await tokenEnviado();
    const entregadaEn = new Date("2030-01-01T15:00:00Z");
    await prisma.pedido.update({ where: { id }, data: { estado: "ENTREGADO" } });
    await prisma.entrega.create({ data: { pedidoId: id, recibidoPor: "Luis", bultosCompletos: true, confirmadaEn: entregadaEn } });
    expect((await seguimientoPublico(token, new Date(entregadaEn.getTime() + 23 * 3_600_000))).estado).toBe("ENTREGADO");
    await expect(seguimientoPublico(token, new Date(entregadaEn.getTime() + 25 * 3_600_000))).rejects.toMatchObject({ status: 404 });
  });

  it("en tránsito incluye la última posición del camión", async () => {
    const id = await pedidoCerrado();
    const token = await tokenEnviado();
    const { rutaId } = await prisma.pedido.update({ where: { id }, data: { estado: "EN_TRANSITO" } });
    await prisma.ruta.update({ where: { id: rutaId! }, data: { estado: "EN_CURSO" } });
    await prisma.posicionRuta.create({ data: { rutaId: rutaId!, lat: 18.5, lng: -69.93, fecha: new Date() } });
    const r = await request(app).get(`/publico/seguimiento/${token}`);
    expect(r.body).toMatchObject({ estado: "EN_TRANSITO", posicion: { lat: 18.5, lng: -69.93 } });
  });
});
