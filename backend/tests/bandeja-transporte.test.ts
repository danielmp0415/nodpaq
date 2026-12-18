import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { pagarLiquidaciones } from "../src/pagos/liquidaciones.service.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Notificacion = { tipo: string; mensaje: string; pedidoId: number | null; rutaId: number | null };
type Bandeja = { notificaciones: Notificacion[]; noLeidas: number };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
let otro: Awaited<ReturnType<typeof crearTransportista>>;
let conductor: { token: string; id: number };
let pedido: { id: number; rutaId: number };
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  t = await crearTransportista(app);
  otro = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
  pedido = (r.body as { pedido: { id: number; rutaId: number } }).pedido;
});
afterEach(() => vi.restoreAllMocks());

const bandeja = async (token: string) => (await request(app).get("/notificaciones").set(auth(token))).body as Bandeja;
const tipos = async (token: string) => (await bandeja(token)).notificaciones.map((n) => n.tipo);

describe("campana del transportista y del conductor", () => {
  it("al cerrar la ruta avisa una vez al admin del transportista y al conductor, no a otro transportista", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    expect(await tipos(t.token)).toEqual(["RUTA_ASIGNADA"]);
    const delConductor = await bandeja(conductor.token);
    expect(delConductor.notificaciones).toEqual([expect.objectContaining({ tipo: "RUTA_ASIGNADA", rutaId: pedido.rutaId, pedidoId: null })]);
    expect(await tipos(otro.token)).toEqual([]);
  });

  it("al cambiar el conductor, el nuevo recibe RUTA_ASIGNADA y el anterior RUTA_QUITADA", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    const nuevo = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { conductorId } = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: nuevo.id } });
    await request(app).patch(`/rutas/${pedido.rutaId}`).set(auth(t.token)).send({ conductorId }).expect(200);
    expect(await tipos(nuevo.token)).toEqual(["RUTA_ASIGNADA"]);
    expect(await tipos(conductor.token)).toEqual(["RUTA_QUITADA", "RUTA_ASIGNADA"]);
  });

  it("cada usuario marca las suyas: leer una no marca las del otro", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    await request(app).post("/notificaciones/leidas").set(auth(t.token)).expect(204);
    expect((await bandeja(t.token)).noLeidas).toBe(0);
    const delConductor = await bandeja(conductor.token);
    expect(delConductor.noLeidas).toBe(1);
  });

  it("el aviso al conductor no lleva montos", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    const [aviso] = (await bandeja(conductor.token)).notificaciones;
    expect(aviso.mensaje).not.toMatch(/RD\$/);
  });

  it("si guardar el aviso falla, el cierre de la ruta queda hecho", async () => {
    vi.spyOn(prisma.avisoTransportista, "createMany").mockRejectedValue(new Error("BD caída"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await cerrarRuta(pedido.rutaId, new Date())).toBe(true);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: pedido.rutaId } })).estado).toBe("PROGRAMADA");
  });

  it("los clientes siguen viendo solo las de sus pedidos; la plataforma → 403", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    expect((await bandeja(cliente.token)).notificaciones.every((n) => n.pedidoId !== null)).toBe(true);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await request(app).get("/notificaciones").set(auth(ap.token))).status).toBe(403);
  });

  it("un pedido cancelado de una ruta cerrada avisa a los dos; una incidencia, al transportista", async () => {
    const segundo = ((await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido())).body as { pedido: { id: number } }).pedido;
    await cerrarRuta(pedido.rutaId, new Date());
    await request(app).post(`/pedidos/${segundo.id}/cancelar`).set(auth(cliente.token)).expect(200);
    expect(await tipos(t.token)).toContain("PEDIDO_CANCELADO");
    expect(await tipos(conductor.token)).toContain("PEDIDO_CANCELADO");
    await request(app).post("/incidencias").set(auth(conductor.token)).send({ pedidoId: pedido.id, tipoId: 1, detalle: "Avería", requiereReasignacion: false }).expect(201);
    expect((await tipos(t.token))[0]).toBe("INCIDENCIA");
    expect(await tipos(conductor.token)).not.toContain("INCIDENCIA");
  });

  it("al pagar la liquidación avisa al transportista", async () => {
    await cerrarRuta(pedido.rutaId, new Date());
    await request(app).post(`/pedidos/${pedido.id}/recogida`).set(auth(conductor.token)).expect(204);
    await request(app).post(`/pedidos/${pedido.id}/entrega`).set(auth(conductor.token))
      .send({ codigo: codigoEntrega(pedido.id), recibidoPor: "A", bultosCompletos: true }).expect(204);
    await prisma.transportista.update({ where: { id: t.transportistaId }, data: { banco: "B", tipoCuenta: "AHORROS", cuentaBancaria: "9601234567", titularCuenta: "T" } });
    await pagarLiquidaciones();
    expect((await tipos(t.token))[0]).toBe("LIQUIDACION");
    expect(await tipos(conductor.token)).not.toContain("LIQUIDACION");
  });
});
