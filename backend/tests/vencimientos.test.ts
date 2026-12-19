import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { estadoDocumento } from "../src/core/camiones/vencimientos.js";
import { prisma } from "../src/db.js";
import { parsearFecha } from "../src/lib/fechas.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
let placa: string;
let conductorId: number;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  t = await crearTransportista(app);
  ({ placa } = await crearCamion(app, t.token));
  conductorId = (await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "VE1", licencia: "L" } })).id;
});

const pedir = (dias: number) => request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(dias) }));
const seguro = (vencimientoPoliza: string, token = t.token) => request(app).patch(`/camiones/${placa}`).set(auth(token)).send({ vencimientoPoliza });
const licencia = (cuerpo: object, token = t.token) => request(app).patch(`/conductores/${conductorId}`).set(auth(token)).send(cuerpo);

describe("vencimiento de la licencia y del seguro (RF-05.9)", () => {
  it("estado: el día del vencimiento todavía vale; avisa desde 30 días antes", () => {
    const hoy = new Date(2026, 11, 18, 22); // de noche en Santo Domingo ya es el día siguiente en UTC
    const estado = (f: string) => estadoDocumento(parsearFecha(f), hoy);
    expect(estadoDocumento(null, hoy)).toBe("SIN_FECHA");
    expect([estado("2026-12-17"), estado("2026-12-18"), estado("2027-01-17"), estado("2027-01-18")]).toEqual(["VENCIDO", "POR_VENCER", "POR_VENCER", "VIGENTE"]);
  });

  it("con el seguro vencido ese día el camión no recibe la ruta; el último día sí, y al renovarlo también", async () => {
    expect((await seguro(fechaEnDias(3))).body).toMatchObject({ vencimientoPoliza: fechaEnDias(3), estadoPoliza: "POR_VENCER" });
    expect((await pedir(4)).status).toBe(409);
    expect((await pedir(3)).status).toBe(201);
    await seguro(fechaEnDias(400)).expect(200);
    expect((await pedir(4)).status).toBe(201);
  });

  it("con la licencia vencida el conductor no se asigna solo ni a mano", async () => {
    await licencia({ vencimientoLicencia: fechaEnDias(3) }).expect(204);
    expect((await pedir(4)).status).toBe(409);
    await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "D", cedula: "VE2", licencia: "L" } });
    const p = await pedir(4);
    expect(p.status).toBe(201);
    const { rutaId } = (p.body as { pedido: { rutaId: number } }).pedido;
    const asignar = () => request(app).patch(`/rutas/${rutaId}`).set(auth(t.token)).send({ conductorId });
    const r = await asignar();
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toBe("La licencia del conductor estará vencida ese día");
    await licencia({ vencimientoLicencia: fechaEnDias(4) }).expect(204);
    expect((await asignar()).status).toBe(200);
  });

  it("conductor ajeno → 404; sin cambios o fecha inválida → 400", async () => {
    const otro = await crearTransportista(app);
    expect((await licencia({ vencimientoLicencia: fechaEnDias(9) }, otro.token)).status).toBe(404);
    expect((await licencia({})).status).toBe(400);
    expect((await licencia({ vencimientoLicencia: "2027-02-30" })).status).toBe(400);
    expect((await seguro("mañana")).status).toBe(400);
  });

  it("el panel cuenta lo vencido, lo que vence pronto y lo que no tiene fecha; un camión vencido no está disponible", async () => {
    await crearCamion(app, t.token);
    await seguro(fechaEnDias(-1)).expect(200);
    await licencia({ vencimientoLicencia: fechaEnDias(10) }).expect(204);
    expect((await request(app).get("/panel/transportista").set(auth(t.token))).body).toMatchObject({
      camiones: 2, disponibles: 1, seguros: { vencidos: 1, porVencer: 0, sinFecha: 1 }, licencias: { vencidos: 0, porVencer: 1, sinFecha: 0 },
    });
    const [c] = (await request(app).get("/conductores").set(auth(t.token))).body as object[];
    expect(c).toMatchObject({ vencimientoLicencia: fechaEnDias(10), estadoLicencia: "POR_VENCER" });
  });
});
