import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { ejecutarJobs } from "../src/jobs.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { pasarelaSimulada, usarPasarela, type Transferencia } from "../src/pagos/pasarela.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Liquidacion = {
  id: number; rutaId: number; bruto: number; comision: number; neto: number; estado: string; referencia: string | null;
  placa: string; fechaRuta: string; fecha: string | null; transportista: { id: number; nombre: string; tieneCuenta: boolean };
  fallo: { fecha: string; motivo: string } | null;
};

let cliente: string;
let transp: Awaited<ReturnType<typeof crearTransportista>>;
let conductor: string;
let plataforma: string;
beforeEach(async () => {
  const e = await crearEmpresa(app);
  await conTarjeta(e.clienteId);
  cliente = e.token;
  transp = await crearTransportista(app);
  await crearCamion(app, transp.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: transp.transportistaId })).token;
  plataforma = (await crearUsuario("ADMIN_PLATAFORMA")).token;
});
afterEach(() => usarPasarela(null));

/** Pedido entregado: la ruta queda COMPLETADA, se cobra y se liquida. */
async function rutaCompletada(extra: Record<string, unknown> = {}): Promise<number> {
  const r = await request(app).post("/pedidos").set(auth(cliente)).send(nuevoPedido(extra));
  const { id, rutaId } = (r.body as { pedido: { id: number; rutaId: number } }).pedido;
  await cerrarRuta(rutaId, new Date());
  await request(app).post(`/pedidos/${id}/recogida`).set(auth(conductor)).expect(204);
  await request(app).post(`/pedidos/${id}/entrega`).set(auth(conductor))
    .send({ codigo: codigoEntrega(id), recibidoPor: "María", bultosCompletos: true }).expect(204);
  return rutaId;
}

const listar = async (token: string, query = "") => (await request(app).get(`/liquidaciones${query}`).set(auth(token))).body as Liquidacion[];
const pagar = (cuerpo: object = {}, token = plataforma) => request(app).post("/liquidaciones/pagar").set(auth(token)).send(cuerpo);
const darCuenta = () => prisma.transportista.update({
  where: { id: transp.transportistaId }, data: { banco: "Banreservas", tipoCuenta: "AHORROS", cuentaBancaria: "9601234567", titularCuenta: "T" },
});

describe("liquidaciones", () => {
  it("al completar la ruta se liquida: bruto = subtotales sin ITBIS, comisión 10 %, una sola vez", async () => {
    const rutaId = await rutaCompletada();
    const { subtotal } = await prisma.factura.findFirstOrThrow({ where: { pedido: { rutaId } } });
    const [l] = await listar(transp.token);
    expect(l).toMatchObject({ rutaId, estado: "PENDIENTE", referencia: null, transportista: { tieneCuenta: false } });
    expect(l.bruto).toBe(subtotal.toNumber());
    expect(l.comision).toBe(Math.round(subtotal.toNumber() * 10) / 100);
    expect(l.neto).toBeCloseTo(l.bruto - l.comision, 2);
    const { liquidarCompletadas } = await import("../src/pagos/liquidaciones.service.js");
    await liquidarCompletadas();
    expect(await prisma.liquidacion.count()).toBe(1);
  });

  it("antes de pagar se liquida la ruta completada que se hubiera quedado sin liquidación", async () => {
    await rutaCompletada();
    await prisma.liquidacion.deleteMany();
    await darCuenta();
    expect((await pagar()).body).toMatchObject({ pagadas: 1 });
  });

  it("sin cuenta bancaria queda pendiente; con cuenta se transfiere, queda PAGADA con referencia y se avisa por correo", async () => {
    await rutaCompletada();
    expect((await pagar()).body).toMatchObject({ pagadas: 0, total: 0, sinCuenta: [expect.stringMatching(/^Transportes/) as string] });
    await darCuenta();
    const eventos = espiarEventos();
    const r = await pagar();
    const [l] = await listar(plataforma, "?estado=PAGADA");
    expect(r.body).toEqual({ pagadas: 1, total: l.neto, sinCuenta: [], fallidas: [] });
    expect(eventos()).toContainEqual(expect.objectContaining({ evento: "liquidaciones_pagadas", pagadas: 1, total: l.neto, sinCuenta: 0, fallidas: 0 }));
    expect(l.referencia).toMatch(/^SIM-TRF-/);
    expect(vi.mocked(enviarCorreo)).toHaveBeenCalledWith(expect.objectContaining({ asunto: "Te pagamos tus liquidaciones", texto: expect.stringContaining("terminada en 4567") as string }));
    expect((await pagar()).body).toMatchObject({ pagadas: 0 }); // ya no quedan pendientes
  });

  it("solo paga las elegidas; si la transferencia falla siguen pendientes con el fallo guardado, que se limpia al pagarla", async () => {
    await rutaCompletada();
    await darCuenta();
    const [l] = await listar(plataforma);
    expect(l.fallo).toBeNull();
    expect((await pagar({ ids: [l.id + 999] })).body).toMatchObject({ pagadas: 0 });
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.resolve({ aprobado: false, referencia: "NO" }) });
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    expect((await listar(plataforma))[0]).toMatchObject({ estado: "PENDIENTE", fallo: { motivo: "La pasarela rechazó la transferencia (ref. NO)" } });
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.reject(new Error("caída")) });
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    expect((await listar(transp.token))[0].fallo).toMatchObject({ motivo: "Error de la pasarela: caída" }); // el transportista también lo ve
    usarPasarela(null);
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 1 });
    expect((await listar(plataforma))[0]).toMatchObject({ estado: "PAGADA", fallo: null });
  });

  it("la pasarela simulada rechaza las cuentas que terminan en 0000 (para la demo)", async () => {
    await rutaCompletada();
    await prisma.transportista.update({ where: { id: transp.transportistaId }, data: { cuentaBancaria: "9600000000" } });
    expect((await pagar()).body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    expect((await listar(plataforma))[0].fallo?.motivo).toMatch(/rechazó/);
  });

  it("el job paga las pendientes los lunes a las 8:00; otro día u otra hora no", async () => {
    await rutaCompletada();
    await darCuenta();
    expect((await ejecutarJobs(new Date(2026, 11, 1, 8, 30))).liquidacionesPagadas).toBe(0); // martes
    expect((await ejecutarJobs(new Date(2026, 10, 30, 18, 30))).liquidacionesPagadas).toBe(0); // lunes de tarde
    expect((await ejecutarJobs(new Date(2026, 10, 30, 8, 30))).liquidacionesPagadas).toBe(1); // lunes 8:30
    await prisma.liquidacion.updateMany({ data: { estado: "PENDIENTE" } });
    expect((await ejecutarJobs(new Date(2026, 10, 30, 8, 31))).liquidacionesPagadas).toBe(0); // ya pagó este lunes
  });

  it("cada transportista ve solo las suyas; solo la plataforma paga; cuerpo inválido → 400", async () => {
    await rutaCompletada();
    const otro = await crearTransportista(app);
    expect(await listar(otro.token)).toEqual([]);
    expect(await listar(plataforma)).toHaveLength(1);
    expect((await request(app).get("/liquidaciones").set(auth(conductor))).status).toBe(403);
    expect((await request(app).get("/liquidaciones").set(auth(cliente))).status).toBe(403);
    expect((await pagar({}, transp.token)).status).toBe(403);
    expect((await pagar({ ids: [] })).status).toBe(400);
    expect((await pagar({ todas: true })).status).toBe(400);
    expect((await request(app).get("/liquidaciones?estado=OTRA").set(auth(plataforma))).status).toBe(400);
  });
});

describe("pagos: avisos, errores largos y registro", () => {
  it("el aviso del pago trae monto y referencia, y solo le llega a ese transportista", async () => {
    await crearTransportista(app); // otro: no debe recibir nada
    await rutaCompletada();
    await darCuenta();
    await pagar().expect(200);
    const [l] = await listar(plataforma);
    const avisos = await prisma.avisoTransportista.findMany({ where: { tipo: "LIQUIDACION" }, include: { usuario: true } });
    expect(avisos.map((a) => a.usuario.transportistaId)).toEqual([transp.transportistaId]);
    expect(avisos[0].mensaje).toBe(`Te pagamos RD$ ${l.neto.toFixed(2)} (ref. ${l.referencia!})`);
  });

  it("un error larguísimo de la pasarela se recorta y no rompe el pago", async () => {
    await rutaCompletada();
    await darCuenta();
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.reject(new Error("x".repeat(500))) });
    const r = await pagar();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    expect((await listar(plataforma))[0].fallo?.motivo).toHaveLength(120);
  });

  it("queda registrado si pagó, faltó la cuenta o falló; sin nada pendiente no se registra", async () => {
    const eventos = espiarEventos();
    const registrados = () => eventos().filter((e) => (e as { evento?: string }).evento === "liquidaciones_pagadas");
    await pagar().expect(200);
    expect(registrados()).toEqual([]);
    await rutaCompletada();
    await pagar().expect(200);
    expect(registrados()).toEqual([expect.objectContaining({ pagadas: 0, sinCuenta: 1, fallidas: 0 })]);
    await darCuenta();
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.resolve({ aprobado: false, referencia: "NO" }) });
    await pagar().expect(200);
    expect(registrados()[1]).toMatchObject({ pagadas: 0, sinCuenta: 0, fallidas: 1 });
  });
});

describe("ganancia estimada de la ruta", () => {
  type RutaGanancia = { id: number; netoEstimado?: number | null };
  const rutaDe = async (token: string, id: number) =>
    ((await request(app).get("/rutas").set(auth(token))).body as RutaGanancia[]).find((r) => r.id === id)!;
  const entregar = async (id: number) => {
    await request(app).post(`/pedidos/${id}/recogida`).set(auth(conductor)).expect(204);
    await request(app).post(`/pedidos/${id}/entrega`).set(auth(conductor))
      .send({ codigo: codigoEntrega(id), recibidoPor: "María", bultosCompletos: true }).expect(204);
  };

  it("el transportista ve el neto estimado y coincide con la liquidación final", async () => {
    const crear = async () => ((await request(app).post("/pedidos").set(auth(cliente)).send(nuevoPedido())).body as { pedido: { id: number; rutaId: number } }).pedido;
    const a = await crear();
    const b = await crear();
    expect(b.rutaId).toBe(a.rutaId);
    await cerrarRuta(a.rutaId, new Date());
    const estimado = (await rutaDe(transp.token, a.rutaId)).netoEstimado;
    expect(estimado).toBeGreaterThan(0);
    await entregar(a.id);
    await entregar(b.id);
    const [l] = await listar(transp.token);
    expect(l.neto).toBe(estimado);
    expect((await rutaDe(transp.token, a.rutaId)).netoEstimado).toBeNull();
  });

  it("el conductor no recibe netoEstimado", async () => {
    const r = await request(app).post("/pedidos").set(auth(cliente)).send(nuevoPedido());
    const { rutaId } = (r.body as { pedido: { rutaId: number } }).pedido;
    await cerrarRuta(rutaId, new Date());
    expect(await rutaDe(conductor, rutaId)).not.toHaveProperty("netoEstimado");
  });
});

describe("liquidaciones de dos rutas del mismo transportista", () => {
  const otroDia = () => ({ fechaRecogida: fechaEnDias(3) }); // al correr el test, no al cargar el archivo
  const subtotalDe = async (rutaId: number) =>
    (await prisma.factura.aggregate({ where: { pedido: { rutaId } }, _sum: { subtotal: true } }))._sum.subtotal?.toNumber();
  const linea = (l: Liquidacion) => `Ruta R-${String(l.rutaId).padStart(4, "0")}: RD$ ${l.neto.toFixed(2)}`;

  it("dos rutas: cada liquidación suma solo sus facturas y una ruta sin completar no se liquida", async () => {
    const r1 = await rutaCompletada();
    const r2 = await rutaCompletada(otroDia());
    const r = await request(app).post("/pedidos").set(auth(cliente)).send(nuevoPedido({ fechaRecogida: fechaEnDias(4) }));
    const abierta = (r.body as { pedido: { rutaId: number } }).pedido.rutaId;
    await cerrarRuta(abierta, new Date());
    const { liquidarCompletadas } = await import("../src/pagos/liquidaciones.service.js");
    await liquidarCompletadas(); // solo las COMPLETADAS: la ruta cerrada sin entregar no se liquida
    const ls = await listar(plataforma);
    expect(ls.map((l) => l.rutaId)).toEqual([r2, r1]);
    for (const l of ls) {
      expect(l.bruto).toBe(await subtotalDe(l.rutaId));
      expect(l).toMatchObject({ placa: expect.any(String) as string, fecha: null, transportista: { id: transp.transportistaId, nombre: expect.stringMatching(/^Transportes/) as string, tieneCuenta: false } });
      expect(new Date(l.fechaRuta).toISOString()).toBe(l.fechaRuta);
    }
    expect(await prisma.liquidacion.count({ where: { rutaId: abierta } })).toBe(0);
  });

  it("paga ambas en una sola transferencia por transportista, con el monto sumado, y avisa con el detalle", async () => {
    await darCuenta();
    await rutaCompletada();
    await rutaCompletada(otroDia());
    expect((await listar(transp.token)).map((l) => l.transportista.tieneCuenta)).toEqual([true, true]);
    const transferir = vi.fn((t: Transferencia) => pasarelaSimulada.transferir(t));
    usarPasarela({ ...pasarelaSimulada, transferir });
    vi.mocked(enviarCorreo).mockClear();
    const [a, b] = await listar(plataforma);
    const total = Math.round((a.neto + b.neto) * 100) / 100;
    expect((await pagar()).body).toMatchObject({ pagadas: 2, total });
    expect(transferir).toHaveBeenCalledTimes(1);
    expect(transferir).toHaveBeenCalledWith({ transportistaId: transp.transportistaId, monto: total, cuenta: "9601234567" });
    const pagadas = await listar(plataforma, "?estado=PAGADA");
    expect(pagadas.map((l) => typeof l.fecha)).toEqual(["string", "string"]);
    expect(await listar(plataforma, "?estado=PENDIENTE")).toEqual([]);
    expect(vi.mocked(enviarCorreo)).toHaveBeenCalledTimes(1);
    const { texto, asunto } = vi.mocked(enviarCorreo).mock.calls[0][0];
    expect(asunto).toBe("Te pagamos tus liquidaciones");
    expect(texto).toContain("terminada en 4567");
    expect(texto.split("\n")).toEqual(expect.arrayContaining([linea(a), linea(b)])); // una ruta por renglón
  });

  it("pagar solo una deja la otra pendiente; sin correo no se avisa; si el correo falla el pago queda", async () => {
    await darCuenta();
    const r1 = await rutaCompletada();
    await rutaCompletada(otroDia());
    const id1 = (await listar(plataforma)).find((l) => l.rutaId === r1)!.id;
    await pagar({ ids: [id1] }).expect(200);
    expect((await listar(plataforma)).map((l) => [l.id === id1, l.estado])).toEqual([[false, "PENDIENTE"], [true, "PAGADA"]]);
    await prisma.transportista.update({ where: { id: transp.transportistaId }, data: { correo: null } });
    vi.mocked(enviarCorreo).mockClear();
    expect((await pagar()).body).toMatchObject({ pagadas: 1 });
    expect(vi.mocked(enviarCorreo)).not.toHaveBeenCalled();
    await prisma.transportista.update({ where: { id: transp.transportistaId }, data: { correo: "t@x.do" } });
    await rutaCompletada({ fechaRecogida: fechaEnDias(4) });
    vi.mocked(enviarCorreo).mockClear();
    vi.mocked(enviarCorreo).mockRejectedValueOnce(new Error("smtp"));
    expect((await pagar()).body).toMatchObject({ pagadas: 1 });
    expect(vi.mocked(enviarCorreo)).toHaveBeenCalledTimes(1); // se intentó, y el rechazo no queda pendiente para otro test
    expect(await listar(plataforma, "?estado=PENDIENTE")).toEqual([]);
  });
});
