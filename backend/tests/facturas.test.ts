import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

const app = createApp();
type Fila = { id: number; numero: string; ncf: string | null; pedidoId: number; sucursal: string | null; total: number; estado: string; emitidaEn: string };
type Respuesta = { facturas: Fila[]; resumen: { pendiente: number; pagadoMes: number } };

let ac: Awaited<ReturnType<typeof crearEmpresa>>;
let cl: { token: string };
let pedidos: number[];
beforeEach(async () => {
  ac = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "FC1", licencia: "L" } });
  const s2 = await crearSucursal(app, ac.token, "Norte");
  cl = await crearUsuario("CLIENTE", { clienteId: ac.clienteId, sucursalId: s2.id });
  pedidos = [];
  for (const token of [ac.token, cl.token]) {
    const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido({ pesoKg: 500 }));
    pedidos.push((r.body as { pedido: { id: number } }).pedido.id);
  }
  const { rutaId } = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidos[0] } });
  await cerrarRuta(rutaId!, new Date());
});

const listar = async (token: string, query = "") => {
  const r = await request(app).get(`/facturas${query}`).set(auth(token));
  return { status: r.status, cuerpo: r.body as Respuesta };
};

describe("GET /facturas", () => {
  it("el AC ve las de toda la empresa, el CL las de su sucursal y otra empresa ninguna", async () => {
    const todas = (await listar(ac.token)).cuerpo.facturas;
    expect(todas.map((f) => f.pedidoId).sort()).toEqual([...pedidos].sort());
    expect(todas[0]).toMatchObject({ numero: expect.stringMatching(/^REC-\d{4}$/) as string, ncf: expect.stringMatching(/^B01\d{8}$/) as string, estado: "EMITIDA" });
    expect(todas.map((f) => f.sucursal).sort()).toEqual(["Norte", "Principal"]);
    const propias = (await listar(cl.token)).cuerpo.facturas;
    expect(propias.map((f) => f.pedidoId)).toEqual([pedidos[1]]);
    const otra = await crearEmpresa(app);
    expect((await listar(otra.token)).cuerpo.facturas).toEqual([]);
    const t = await crearTransportista(app);
    expect((await listar(t.token)).status).toBe(403);
  });

  it("filtra por estado y por fecha, no muestra las anuladas y resume lo pendiente y lo pagado este mes", async () => {
    const [pagada, anulada] = await prisma.factura.findMany({ where: { pedidoId: { in: pedidos } }, orderBy: { id: "asc" } });
    await prisma.factura.update({ where: { id: pagada.id }, data: { estado: "PAGADA" } });
    await prisma.pago.create({ data: { facturaId: pagada.id, monto: pagada.total, metodo: "TARJETA", estado: "APROBADO", referencia: "X", fecha: new Date() } });
    const { cuerpo } = await listar(ac.token);
    expect(cuerpo.resumen).toEqual({ pendiente: anulada.total.toNumber(), pagadoMes: pagada.total.toNumber() });
    expect((await listar(ac.token, "?estado=PAGADA")).cuerpo.facturas.map((f) => f.id)).toEqual([pagada.id]);
    await prisma.factura.update({ where: { id: anulada.id }, data: { estado: "ANULADA" } });
    expect((await listar(ac.token)).cuerpo.facturas.map((f) => f.id)).toEqual([pagada.id]);
    expect((await listar(ac.token, `?desde=${fechaEnDias(1)}`)).cuerpo.facturas).toEqual([]);
    expect((await listar(ac.token, `?hasta=${fechaEnDias(0)}`)).cuerpo.facturas).toHaveLength(1);
    expect((await listar(ac.token, "?estado=OTRO")).status).toBe(400);
  });
});
