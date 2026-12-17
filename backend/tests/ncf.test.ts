import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { siguienteNcf } from "../src/pagos/ncf.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, nuevoPedido } from "./helpers.js";

const app = createApp();
const enTx = () => prisma.$transaction((tx) => siguienteNcf(tx, new Date()));
afterEach(() => vi.restoreAllMocks());

describe("siguienteNcf (B01, crédito fiscal)", () => {
  it("dos emisiones en paralelo reciben números distintos y consecutivos", async () => {
    const [a, b] = await Promise.all([enTx(), enTx()]);
    expect([a, b].sort()).toEqual(["B0100000001", "B0100000002"]);
  });

  it("agotada o vencida: sin NCF y el error queda registrado", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await prisma.$executeRaw`UPDATE secuencia_ncf SET siguiente = hasta + 1`;
    expect(await enTx()).toBeNull();
    await prisma.$executeRaw`UPDATE secuencia_ncf SET siguiente = 1, vence = DATE '2020-01-01'`;
    expect(await enTx()).toBeNull();
    expect(error.mock.calls.filter(([l]) => String(l).includes("Secuencia de NCF B01 agotada o vencida"))).toHaveLength(2);
  });
});

describe("NCF en la factura", () => {
  it("el cierre emite la factura con su NCF y el recibo lo muestra; la lista también", async () => {
    const e = await crearEmpresa(app);
    const t = await crearTransportista(app);
    await crearCamion(app, t.token);
    await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "NCF1", licencia: "L" } });
    const p = (await request(app).post("/pedidos").set(auth(e.token)).send(nuevoPedido())).body as { pedido: { id: number; rutaId: number } };
    await cerrarRuta(p.pedido.rutaId, new Date());
    const f = await request(app).get(`/pedidos/${p.pedido.id}/factura`).set(auth(e.token));
    expect(f.body).toMatchObject({ ncf: "B0100000001" });
    const lista = await request(app).get("/facturas").set(auth(e.token));
    expect((lista.body as { facturas: { ncf: string }[] }).facturas[0].ncf).toBe("B0100000001");
  });
});
