import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const SANTO_DOMINGO = { lat: 18.4861, lng: -69.9312 };
const SANTIAGO = { lat: 19.4517, lng: -70.697 };

async function conFlota({ aprobado = true } = {}) {
  const t = await crearTransportista(app, { aprobado });
  await crearCamion(app, t.token, { capacidadPesoKg: 10_000, costoPorKm: 100 });
  return t;
}

const cotizar = (cuerpo: Record<string, unknown>) => request(app).post("/publico/cotizacion").send(cuerpo);

describe("POST /publico/cotizacion", () => {
  it("sin sesión estima la parte del camión según el peso, con el umbral de cierre si aún no hay rutas", async () => {
    await conFlota();
    const r = await cotizar({ origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 1800 });
    expect(r.status).toBe(200);
    const { distanciaKm, precioCamion, precioEstimado, participacion } = r.body as Record<string, number>;
    expect(distanciaKm).toBeGreaterThan(100);
    expect(precioCamion).toBeCloseTo(distanciaKm * 100, 0);
    expect(participacion).toBe(0.2); // 1800 kg de un camión de 10 t lleno al 90 %
    expect(precioEstimado).toBeCloseTo(precioCamion * 0.2, 1);
  });

  it("nunca cobra más que el camión completo", async () => {
    await conFlota();
    const r = await cotizar({ origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 9_500 }); // cabe, pero pasa del 90 % de llenado
    expect((r.body as { participacion: number }).participacion).toBe(1);
  });

  it("si ningún camión aprobado lleva ese peso, 422 en vez de un precio", async () => {
    await conFlota();
    const r = await cotizar({ origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 10_001 });
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("10000 kg");
  });

  it("solo cuenta camiones de transportistas aprobados", async () => {
    await conFlota({ aprobado: false });
    const r = await cotizar({ origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 500 });
    expect(r.status).toBe(503);
  });

  it("rechaza puntos fuera del país, campos de más y origen igual al destino", async () => {
    await conFlota();
    expect((await cotizar({ origen: { lat: 40.7, lng: -74 }, destino: SANTIAGO, pesoKg: 500 })).status).toBe(400);
    expect((await cotizar({ origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 500, extra: 1 })).status).toBe(400);
    expect((await cotizar({ origen: SANTO_DOMINGO, destino: SANTO_DOMINGO, pesoKg: 500 })).status).toBe(422);
  });

  it("tope de 20 cotizaciones por IP cada 15 minutos", async () => {
    await conFlota();
    const cuerpo = { origen: SANTO_DOMINGO, destino: SANTIAGO, pesoKg: 500 };
    for (let i = 0; i < 20; i++) expect((await cotizar(cuerpo)).status).toBe(200);
    expect((await cotizar(cuerpo)).status).toBe(429);
  });
});

async function pedidoDeEmpresa() {
  const t = await conFlota();
  await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  const empresa = await crearEmpresa(app);
  await conTarjeta(empresa.clienteId);
  const r = await request(app).post("/pedidos").set(auth(empresa.token)).send(nuevoPedido());
  if (r.status !== 201) throw new Error(JSON.stringify(r.body));
  const { pedido } = r.body as { pedido: { id: number; creadoPor: { id: number } } };
  const { correo } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: pedido.creadoPor.id } });
  return { empresa, id: pedido.id, correo };
}

const rastrear = (cuerpo: Record<string, unknown>) => request(app).post("/publico/rastreo").send(cuerpo);
const codigo = (id: number) => `PED-${String(id).padStart(4, "0")}`;

describe("POST /publico/rastreo", () => {
  it("con el código y un correo de la empresa devuelve solo estado, provincias y horas", async () => {
    const { id, correo, empresa } = await pedidoDeEmpresa();
    const otro = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId });
    const { correo: deColega } = await prisma.usuarioCliente.findUniqueOrThrow({ where: { id: otro.id } });
    for (const c of [correo.toUpperCase(), deColega]) {
      const r = await rastrear({ codigo: codigo(id), correo: c });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ id, estado: "ASIGNADO", origen: "Santo Domingo", destino: "Santo Domingo", recogidoEn: null, entregadoEn: null });
      expect(Object.keys(r.body as object)).not.toEqual(expect.arrayContaining(["precioCotizado", "codigoEntrega"]));
      expect(JSON.stringify(r.body)).not.toContain("Herrera");
    }
  });

  it("el mismo 404 si el pedido no existe o el correo es de otra empresa", async () => {
    const { id } = await pedidoDeEmpresa();
    const ajena = await crearEmpresa(app);
    const { correo: ajeno } = await prisma.usuarioCliente.findFirstOrThrow({ where: { empresaId: ajena.clienteId } });
    const a = await rastrear({ codigo: codigo(id), correo: ajeno });
    const b = await rastrear({ codigo: codigo(id + 999), correo: ajeno });
    expect([a.status, b.status]).toEqual([404, 404]);
    expect(a.body).toEqual(b.body);
  });

  it("valida el formato y corta a los 10 intentos por IP", async () => {
    expect((await rastrear({ codigo: "142; drop", correo: "a@b.do" })).status).toBe(400);
    for (let i = 0; i < 9; i++) await rastrear({ codigo: "PED-0001", correo: "a@b.do" });
    expect((await rastrear({ codigo: "PED-0001", correo: "a@b.do" })).status).toBe(429);
  });
});
