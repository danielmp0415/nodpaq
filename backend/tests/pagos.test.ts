import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { cobrarRutaCompletada } from "../src/pagos/cobros.service.js";
import { pasarelaSimulada, usarPasarela } from "../src/pagos/pasarela.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Pedido = { id: number; rutaId: number };
type Factura = { estado: string; pago: { estado: string; referencia: string | null; metodo: string } | null; desglose: { total: number } };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
});
afterEach(() => {
  usarPasarela(null);
  vi.restoreAllMocks();
});

async function cerrado(extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  const p = (r.body as { pedido: Pedido }).pedido;
  await cerrarRuta(p.rutaId, new Date());
  return p;
}

async function completar(id: number) {
  await request(app).post(`/pedidos/${id}/recogida`).set(auth(conductor)).expect(204);
  await request(app).post(`/pedidos/${id}/entrega`).set(auth(conductor))
    .send({ codigo: codigoEntrega(id), recibidoPor: "María", bultosCompletos: true }).expect(204);
}

const factura = async (id: number) => (await request(app).get(`/pedidos/${id}/factura`).set(auth(cliente.token))).body as Factura;
const pagar = (id: number, cuerpo: object = {}, token = cliente.token) =>
  request(app).post(`/pedidos/${id}/factura/pagar`).set(auth(token)).send(cuerpo);
const rechazar = () => usarPasarela({ ...pasarelaSimulada, cobrar: ({ facturaId }) => Promise.resolve({ aprobado: false, referencia: `NO-${facturaId}` }) });

describe("cobro al completar la ruta", () => {
  it("al cerrar la factura queda EMITIDA sin pago; al completar la ruta se cobra y queda PAGADA", async () => {
    const p = await cerrado();
    expect(await factura(p.id)).toMatchObject({ estado: "EMITIDA", pago: null, tarjeta: { marca: "VISA", ultimos4: "4242" } });
    const eventos = espiarEventos();
    await completar(p.id);
    const f = await factura(p.id);
    expect(f).toMatchObject({ estado: "PAGADA", pago: { estado: "APROBADO" } });
    const pago = await prisma.pago.findFirstOrThrow();
    expect(pago).toMatchObject({ metodo: "VISA •••• 4242", estado: "APROBADO" });
    expect(pago.monto.toNumber()).toBe(f.desglose.total);
    expect(eventos()).toContainEqual(expect.objectContaining({ evento: "factura_cobrada", monto: f.desglose.total, aprobado: true }));
  });

  it("si la pasarela rechaza, la factura queda PENDIENTE_PAGO y la entrega no se ve afectada", async () => {
    const p = await cerrado();
    rechazar();
    await completar(p.id);
    expect(await factura(p.id)).toMatchObject({ estado: "PENDIENTE_PAGO", pago: { estado: "RECHAZADO" } });
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: p.id } })).estado).toBe("ENTREGADO");
  });

  it("sin tarjeta predeterminada no hay intento: la factura queda PENDIENTE_PAGO y pagar da 409; con tarjeta se cobra", async () => {
    const p = await cerrado();
    await prisma.tarjeta.deleteMany({ where: { empresaId: cliente.clienteId } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await completar(p.id);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/"No se pudo cobrar la factura \d+:","error":"La empresa no tiene una tarjeta predeterminada"/));
    expect(await factura(p.id)).toMatchObject({ estado: "PENDIENTE_PAGO", pago: null, tarjeta: null });
    expect((await pagar(p.id)).body).toEqual({ error: "La empresa no tiene una tarjeta predeterminada" });
    await request(app).post("/tarjetas").set(auth(cliente.token)).send({ numero: "5555555555554444", mes: 1, anio: 2099, cvv: "321", titular: "Ana" }).expect(201);
    expect((await pagar(p.id)).body).toMatchObject({ estado: "PAGADA", pago: { metodo: "MASTERCARD •••• 4444" } });
  });

  it("un error de la pasarela solo se registra en el log", async () => {
    const p = await cerrado();
    usarPasarela({ ...pasarelaSimulada, cobrar: () => Promise.reject(new Error("caída")) });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await completar(p.id);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/"No se pudo cobrar la factura \d+:","error":"caída"/));
    expect((await factura(p.id)).estado).toBe("EMITIDA");
  });
});

describe("aviso de cobro rechazado en la campana", () => {
  const avisos = async (pedidoId: number) => (await prisma.notificacion.findMany({ where: { pedidoId, tipo: "COBRO_RECHAZADO" } })).map((n) => n.mensaje);
  const inicio = (id: number) => `No se pudo cobrar el pedido PED-${String(id).padStart(4, "0")}: `;

  it("cobrada no avisa; rechazada dice por qué", async () => {
    const cobrada = await cerrado();
    await completar(cobrada.id);
    expect(await avisos(cobrada.id)).toEqual([]);
    const rechazada = await cerrado({ fechaRecogida: fechaEnDias(3) });
    rechazar();
    await completar(rechazada.id);
    expect(await avisos(rechazada.id)).toEqual([`${inicio(rechazada.id)}la pasarela rechazó la tarjeta: reintenta desde el recibo`]);
  });

  it("sin tarjeta predeterminada pide registrar una", async () => {
    const p = await cerrado();
    await prisma.tarjeta.deleteMany({ where: { empresaId: cliente.clienteId } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await completar(p.id);
    expect(await avisos(p.id)).toEqual([`${inicio(p.id)}no hay una tarjeta predeterminada: registra una y reintenta desde el recibo`]);
  });
});

describe("POST /pedidos/:id/factura/pagar", () => {
  it("reintento: «Simular fallo» lo deja pendiente y «Pagar» lo cobra; pagada no se cobra dos veces", async () => {
    const p = await cerrado();
    rechazar();
    await completar(p.id);
    usarPasarela(null);
    const fallo = await pagar(p.id, { simularFallo: true });
    expect(fallo.status).toBe(200);
    expect(fallo.body).toMatchObject({ estado: "PENDIENTE_PAGO", pago: { estado: "RECHAZADO" } });
    const ok = await pagar(p.id);
    expect(ok.body).toMatchObject({ estado: "PAGADA", pago: { estado: "APROBADO" } });
    expect(await prisma.pago.count()).toBe(1); // guarda el último intento
    const otra = await pagar(p.id);
    expect(otra.status).toBe(409);
    expect(otra.body).toEqual({ error: "La factura no tiene un cobro pendiente" });
  });

  it("en producción «Simular fallo» se ignora y la factura se cobra", async () => {
    const p = await cerrado();
    rechazar();
    await completar(p.id);
    usarPasarela(null);
    config.simulaciones = false;
    try {
      expect((await pagar(p.id, { simularFallo: true })).body).toMatchObject({ estado: "PAGADA", pago: { estado: "APROBADO" } });
    } finally {
      config.simulaciones = true;
    }
  });

  it("antes de la entrega no se puede pagar (ni simular fallo): la factura sigue EMITIDA y se cobra al completar", async () => {
    const p = await cerrado();
    const r = await pagar(p.id, { simularFallo: true });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "La factura se cobra al completar la ruta" });
    expect(await factura(p.id)).toMatchObject({ estado: "EMITIDA", pago: null });
    await completar(p.id);
    expect(await factura(p.id)).toMatchObject({ estado: "PAGADA", pago: { estado: "APROBADO" } });
  });

  it("al completar la ruta también se cobra una factura que ya estaba PENDIENTE_PAGO", async () => {
    const p = await cerrado();
    await prisma.factura.updateMany({ where: { pedidoId: p.id }, data: { estado: "PENDIENTE_PAGO" } });
    await completar(p.id);
    expect(await factura(p.id)).toMatchObject({ estado: "PAGADA", pago: { estado: "APROBADO" } });
  });

  it("cancelar un pedido con la factura ya pagada → 409 sin tocar el pago ni cobrar otra vez", async () => {
    const p = await cerrado();
    await prisma.factura.updateMany({ where: { pedidoId: p.id }, data: { estado: "PAGADA" } });
    const cobrar = vi.fn((d: Parameters<typeof pasarelaSimulada.cobrar>[0]) => pasarelaSimulada.cobrar(d));
    usarPasarela({ ...pasarelaSimulada, cobrar });
    const r = await request(app).post(`/pedidos/${p.id}/cancelar`).set(auth(cliente.token));
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "El pedido ya está pagado: no se puede cancelar" });
    expect(cobrar).not.toHaveBeenCalled();
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: p.id } })).estado).not.toBe("CANCELADO");
    expect((await factura(p.id)).estado).toBe("PAGADA");
  });

  it("sin factura → 409; pedido ajeno → 404; transportista → 403; cuerpo inválido → 400", async () => {
    const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
    const p = (r.body as { pedido: Pedido }).pedido;
    expect((await pagar(p.id)).status).toBe(409);
    const otra = await crearEmpresa(app);
    expect((await pagar(p.id, {}, otra.token)).status).toBe(404);
    const t = await crearTransportista(app);
    expect((await pagar(p.id, {}, t.token)).status).toBe(403);
    expect((await pagar(p.id, { simularFallo: "sí" })).status).toBe(400);
  });
});

describe("cobro: qué ruta y qué tarjeta", () => {
  const estado = async (id: number) => (await prisma.factura.findUniqueOrThrow({ where: { pedidoId: id } })).estado;

  it("completar una ruta cobra solo sus facturas; una ruta sin completar o inexistente no cobra", async () => {
    const p1 = await cerrado();
    const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(3) }));
    const p2 = (r.body as { pedido: Pedido }).pedido;
    await cerrarRuta(p2.rutaId, new Date());
    expect(p2.rutaId).not.toBe(p1.rutaId);
    await cobrarRutaCompletada(p2.rutaId);
    expect(await estado(p2.id)).toBe("EMITIDA");
    await expect(cobrarRutaCompletada(999_999)).resolves.toBeUndefined();
    await completar(p1.id);
    expect([await estado(p1.id), await estado(p2.id)]).toEqual(["PAGADA", "EMITIDA"]);
  });

  it("cobra a la tarjeta predeterminada aunque no sea la primera", async () => {
    // La consulta de cobro no ordena: la no predeterminada se inserta primero para que sin el filtro se elija esa.
    // shortcut: depende del orden en que Postgres devuelve una tabla recién llenada; si se vuelve inestable, ordenar en la consulta.
    await prisma.tarjeta.deleteMany({ where: { empresaId: cliente.clienteId } });
    const tarjeta = { empresaId: cliente.clienteId, mesVencimiento: 12, anioVencimiento: 2099, titular: "Ana Pérez" };
    await prisma.tarjeta.create({ data: { ...tarjeta, marca: "VISA", ultimos4: "4242", token: "tok_otra", predeterminada: false } });
    await prisma.tarjeta.create({ data: { ...tarjeta, marca: "MASTERCARD", ultimos4: "0005", token: "tok_pred", predeterminada: true } });
    const cobrar = vi.fn((d: Parameters<typeof pasarelaSimulada.cobrar>[0]) => pasarelaSimulada.cobrar(d));
    usarPasarela({ ...pasarelaSimulada, cobrar });
    const p = await cerrado();
    await completar(p.id);
    const f = await factura(p.id);
    expect(f.pago).toMatchObject({ estado: "APROBADO", metodo: "MASTERCARD •••• 0005", referencia: expect.stringMatching(/^SIM-/) as string });
    expect(cobrar).toHaveBeenCalledWith(expect.objectContaining({ token: "tok_pred" }));
  });
});

describe("GET /cobros", () => {
  it("lista para la plataforma las facturas por cobrar (EMITIDA y PENDIENTE_PAGO) y las pagadas, con la empresa", async () => {
    const rechazada = await cerrado();
    rechazar();
    await completar(rechazada.id);
    const emitida = await cerrado({ fechaRecogida: fechaEnDias(3) });
    const pagada = await cerrado({ fechaRecogida: fechaEnDias(4) });
    await prisma.factura.update({ where: { pedidoId: pagada.id }, data: { estado: "PAGADA" } });
    const ap = (await crearUsuario("ADMIN_PLATAFORMA")).token;
    const r = await request(app).get("/cobros").set(auth(ap));
    expect(r.status).toBe(200);
    const filas = r.body as { pedidoId: number; estado: string; empresa: string; empresaId: number; total: number; ultimoIntento: string | null }[];
    expect(filas.map((f) => [f.pedidoId, f.estado])).toEqual([[rechazada.id, "PENDIENTE_PAGO"], [emitida.id, "EMITIDA"], [pagada.id, "PAGADA"]]);
    expect(filas[0].ultimoIntento).not.toBeNull();
    expect(filas[0].empresa).toBeTruthy();
    expect(filas[0].empresaId).toBe(cliente.clienteId);
    expect(filas[1]).toMatchObject({ ultimoIntento: null, total: (await factura(emitida.id)).desglose.total });
  });

  it("sin las anuladas; la más vieja primero y, con la misma fecha, la de número menor", async () => {
    const [a, b, anulada] = [
      await cerrado(), await cerrado({ fechaRecogida: fechaEnDias(3) }), await cerrado({ fechaRecogida: fechaEnDias(4) }),
    ].map((p) => p.id);
    const cambiar = (pedidoId: number, data: { estado?: string; emitidaEn?: Date }) => prisma.factura.update({ where: { pedidoId }, data });
    const ap = (await crearUsuario("ADMIN_PLATAFORMA")).token;
    const orden = async () => ((await request(app).get("/cobros").set(auth(ap))).body as { pedidoId: number }[]).map((f) => f.pedidoId);
    await cambiar(anulada, { estado: "ANULADA" });
    // Cada vez se actualizan al revés de lo esperado: sin ORDER BY, Postgres suele devolverlas en ese orden.
    const ayer = new Date(Date.now() - 24 * 3_600_000);
    await cambiar(b, { emitidaEn: ayer });
    await cambiar(a, { emitidaEn: ayer });
    expect(await orden()).toEqual([a, b]);
    await cambiar(a, { emitidaEn: new Date() });
    await cambiar(b, { emitidaEn: ayer });
    expect(await orden()).toEqual([b, a]);
  });

  it("solo la plataforma", async () => {
    expect((await request(app).get("/cobros").set(auth(cliente.token))).status).toBe(403);
  });
});
