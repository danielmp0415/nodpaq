import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

const app = createApp();
type Ped = { id: number; rutaId: number; precioCotizado: number; precioIndividual: number };

let a: Awaited<ReturnType<typeof crearEmpresa>>;
let placa: string;
beforeEach(async () => {
  a = await crearEmpresa(app);
  const t = await crearTransportista(app);
  placa = (await crearCamion(app, t.token)).placa;
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "F1", licencia: "L" } });
});

async function crear(token: string): Promise<Ped> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido());
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Ped }).pedido;
}
const getFactura = (id: number, token = a.token) => request(app).get(`/pedidos/${id}/factura`).set(auth(token));
const round2 = (n: number) => Math.round(n * 100) / 100;

describe("GET /pedidos/:id/factura", () => {
  it("409 antes del cierre; después incluye número, empresa, ruta y desglose", async () => {
    const p = await crear(a.token);
    const antes = await getFactura(p.id);
    expect(antes.status).toBe(409);
    expect(antes.body).toEqual({ error: "La factura se emite cuando la ruta cierra" });

    await cerrarRuta(p.rutaId, new Date());
    const f = await getFactura(p.id);
    expect(f.status).toBe(200);
    const empresa = await prisma.empresa.findUniqueOrThrow({ where: { id: a.clienteId } });
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: p.rutaId } });
    const pedido = await prisma.pedido.findUniqueOrThrow({ where: { id: p.id } });
    const itbis = round2(p.precioCotizado * 0.18);
    expect(f.body).toMatchObject({
      numero: "REC-0001",
      emitidaEn: expect.any(String) as string,
      pedido: { id: p.id, estado: "PROGRAMADO" },
      empresa: { nombre: empresa.nombre, rnc: empresa.rnc },
      ruta: { id: p.rutaId, placa, fechaRecogida: fechaEnDias(2) },
      desglose: {
        distanciaPedidoKm: pedido.distanciaCompartidaKm!.toNumber(), costoRuta: ruta.costoTotal.toNumber(), participacion: 1,
        precio: p.precioCotizado, precioIndividual: p.precioIndividual, ahorro: 0, itbis, total: round2(p.precioCotizado + itbis),
      },
    });
    expect((f.body as { desglose: { tonKm: number } }).desglose.tonKm).toBeGreaterThan(0);
  });

  it("factura de pedido ajeno → 404; roles de transporte → 403", async () => {
    const b = await crearEmpresa(app);
    const p = await crear(b.token);
    await cerrarRuta(p.rutaId, new Date());
    expect((await getFactura(p.id)).status).toBe(404);
    expect((await getFactura(p.id, b.token)).status).toBe(200);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await getFactura(p.id, ap.token)).status).toBe(200);
    const t = await crearTransportista(app);
    expect((await getFactura(p.id, t.token)).status).toBe(403);
  });
});

describe("GET /pedidos/:id/factura.pdf", () => {
  it("descarga el PDF con su nombre; antes del cierre 409; ajeno 404", async () => {
    const p = await crear(a.token);
    expect((await request(app).get(`/pedidos/${p.id}/factura.pdf`).set(auth(a.token))).status).toBe(409);
    await cerrarRuta(p.rutaId, new Date());
    const r = await request(app).get(`/pedidos/${p.id}/factura.pdf`).set(auth(a.token)).buffer(true);
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("application/pdf");
    expect(r.headers["content-disposition"]).toBe(`attachment; filename="Factura REC-0001 PED-${String(p.id).padStart(4, "0")}.pdf"`);
    expect((r.body as Buffer).subarray(0, 4).toString()).toBe("%PDF");
    const otra = await crearEmpresa(app);
    expect((await request(app).get(`/pedidos/${p.id}/factura.pdf`).set(auth(otra.token))).status).toBe(404);
  });
});
