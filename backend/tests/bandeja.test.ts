import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { resolverReclamo } from "../src/core/reclamos/reclamos.service.js";
import { registrarNotificacion } from "../src/notificaciones/notificaciones.service.js";
import { cobrarFactura } from "../src/pagos/cobros.service.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Bandeja = { notificaciones: { tipo: string; mensaje: string; pedidoId: number; enviadaEn: string }[]; noLeidas: number };

let ac: Awaited<ReturnType<typeof crearEmpresa>>;
let cl: { token: string; id: number };
let pedidoAc: { id: number; rutaId: number };
let pedidoCl: { id: number; rutaId: number };
beforeEach(async () => {
  ac = await crearEmpresa(app);
  await conTarjeta(ac.clienteId);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "BJ1", licencia: "L" } });
  const norte = await crearSucursal(app, ac.token, "Norte");
  cl = await crearUsuario("CLIENTE", { clienteId: ac.clienteId, sucursalId: norte.id });
  const crear = async (token: string) => ((await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido({ pesoKg: 500 }))).body as { pedido: { id: number; rutaId: number } }).pedido;
  pedidoAc = await crear(ac.token);
  pedidoCl = await crear(cl.token);
});

const bandeja = async (token: string) => (await request(app).get("/notificaciones").set(auth(token))).body as Bandeja;
const tipos = async (token: string) => (await bandeja(token)).notificaciones.map((n) => n.tipo);

describe("GET /notificaciones", () => {
  it("el AC ve las de la empresa y el CL las de su sucursal; leídas es por usuario", async () => {
    const hace = new Date(Date.now() - 60_000);
    await registrarNotificacion({ pedidoId: pedidoAc.id, tipo: "RECOGIDA", mensaje: "Recogimos A", ahora: hace });
    await registrarNotificacion({ pedidoId: pedidoCl.id, tipo: "RECOGIDA", mensaje: "Recogimos B", ahora: hace });
    expect(await bandeja(ac.token)).toMatchObject({ noLeidas: 2 });
    const delCl = await bandeja(cl.token);
    expect(delCl.notificaciones.map((n) => n.pedidoId)).toEqual([pedidoCl.id]);
    expect(delCl.noLeidas).toBe(1);
    expect((await request(app).post("/notificaciones/leidas").set(auth(ac.token))).status).toBe(204);
    expect((await bandeja(ac.token)).noLeidas).toBe(0);
    expect((await bandeja(cl.token)).noLeidas).toBe(1); // otro usuario de la misma empresa
    await registrarNotificacion({ pedidoId: pedidoAc.id, tipo: "ENTREGA", mensaje: "Entregamos A", ahora: new Date(Date.now() + 1000) });
    expect((await bandeja(ac.token)).noLeidas).toBe(1);
    const t = await crearTransportista(app);
    expect((await bandeja(t.token)).notificaciones).toEqual([]); // el transportista tiene su propia campana: no ve las de los clientes
  });
});

describe("avisos nuevos en la bandeja", () => {
  it("cobro rechazado, cancelación y reclamo resuelto dejan su notificación", async () => {
    await cerrarRuta(pedidoAc.rutaId, new Date());
    const f = await prisma.factura.findUniqueOrThrow({ where: { pedidoId: pedidoAc.id } });
    expect(await cobrarFactura(f.id, { simularFallo: true })).toBe(false);
    expect(await tipos(ac.token)).toContain("COBRO_RECHAZADO");

    expect((await request(app).post(`/pedidos/${pedidoCl.id}/cancelar`).set(auth(cl.token))).status).toBe(200);
    expect(await tipos(cl.token)).toContain("CANCELACION");

    const { id } = await prisma.reclamo.create({ data: { pedidoId: pedidoCl.id, tipo: "DANO", detalle: "Caja rota", estado: "ABIERTO" } });
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    await resolverReclamo({ id: ap.id, rol: "ADMIN_PLATAFORMA" } as Parameters<typeof resolverReclamo>[0], { id, nota: "Reembolsado" });
    const delCl = await bandeja(cl.token);
    expect(delCl.notificaciones.find((n) => n.tipo === "RECLAMO_RESUELTO")?.mensaje).toContain("Reembolsado");
  });
});
