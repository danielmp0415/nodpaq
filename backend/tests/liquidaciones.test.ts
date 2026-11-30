import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { ejecutarJobs } from "../src/jobs.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { pasarelaSimulada, usarPasarela } from "../src/pagos/pasarela.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Liquidacion = { id: number; rutaId: number; bruto: number; comision: number; neto: number; estado: string; referencia: string | null; transportista: { tieneCuenta: boolean } };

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
async function rutaCompletada(): Promise<number> {
  const r = await request(app).post("/pedidos").set(auth(cliente)).send(nuevoPedido());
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
    const r = await pagar();
    const [l] = await listar(plataforma, "?estado=PAGADA");
    expect(r.body).toEqual({ pagadas: 1, total: l.neto, sinCuenta: [], fallidas: [] });
    expect(l.referencia).toMatch(/^SIM-TRF-/);
    expect(vi.mocked(enviarCorreo)).toHaveBeenCalledWith(expect.objectContaining({ asunto: "Te pagamos tus liquidaciones", texto: expect.stringContaining("terminada en 4567") as string }));
    expect((await pagar()).body).toMatchObject({ pagadas: 0 }); // ya no quedan pendientes
  });

  it("solo paga las elegidas; si la transferencia falla siguen pendientes", async () => {
    await rutaCompletada();
    await darCuenta();
    const [l] = await listar(plataforma);
    expect((await pagar({ ids: [l.id + 999] })).body).toMatchObject({ pagadas: 0 });
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.resolve({ aprobado: false, referencia: "NO" }) });
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    usarPasarela({ ...pasarelaSimulada, transferir: () => Promise.reject(new Error("caída")) });
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 0, fallidas: [expect.any(String) as string] });
    usarPasarela(null);
    expect((await pagar({ ids: [l.id] })).body).toMatchObject({ pagadas: 1 });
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
