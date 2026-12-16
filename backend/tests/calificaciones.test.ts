import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Pedido = { id: number; rutaId: number };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let transportista: Awaited<ReturnType<typeof crearTransportista>>;
let conductor: string;
beforeEach(async () => {
  cliente = await crearEmpresa(app, { razonSocial: "Ferretería Sur" });
  transportista = await crearTransportista(app);
  await crearCamion(app, transportista.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: transportista.transportistaId })).token;
});

async function creado(dias = 2): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(dias) }));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}
async function entregado(dias = 2): Promise<Pedido> {
  const p = await creado(dias);
  await cerrarRuta(p.rutaId, new Date());
  await request(app).post(`/pedidos/${p.id}/recogida`).set(auth(conductor)).expect(204);
  await request(app).post(`/pedidos/${p.id}/entrega`).set(auth(conductor))
    .send({ codigo: codigoEntrega(p.id), recibidoPor: "María", bultosCompletos: true }).expect(204);
  return p;
}
const calificar = (id: number, cuerpo: object, token = cliente.token) =>
  request(app).post(`/pedidos/${id}/calificacion`).set(auth(token)).send(cuerpo);
const notas = { notaConductor: 5, notaServicio: 4, comentario: "  Muy puntual  " };

describe("calificar un pedido", () => {
  it("guarda las dos notas, las devuelve en el pedido y actualiza el promedio del transportista", async () => {
    const { id } = await entregado();
    const r = await calificar(id, notas);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ calificacion: { notaConductor: 5, notaServicio: 4, comentario: "Muy puntual" } });
    const t = await prisma.transportista.findUniqueOrThrow({ where: { id: transportista.transportistaId } });
    expect(t.calificacion?.toNumber()).toBe(4.5);
  });

  it("sin comentario lo guarda como null", async () => {
    const { id } = await entregado();
    const r = await calificar(id, { notaConductor: 3, notaServicio: 3, comentario: "   " });
    expect(r.body).toMatchObject({ calificacion: { comentario: null } });
  });

  it("rechaza un pedido no entregado, uno ya calificado y notas fuera de 1 a 5", async () => {
    const pendiente = await creado();
    expect((await calificar(pendiente.id, notas)).status).toBe(409);
    const { id } = await entregado();
    expect((await calificar(id, { ...notas, notaServicio: 6 })).status).toBe(400);
    expect((await calificar(id, { ...notas, notaConductor: 0 })).status).toBe(400);
    expect((await calificar(id, notas)).status).toBe(200);
    expect((await calificar(id, notas)).status).toBe(409);
  });

  it("otra empresa ve 404 y el conductor no puede calificar", async () => {
    const { id } = await entregado();
    const otra = await crearEmpresa(app);
    expect((await calificar(id, notas, otra.token)).status).toBe(404);
    expect((await calificar(id, notas, conductor)).status).toBe(403);
  });
});

describe("ver calificaciones", () => {
  it("el transportista ve promedios por conductor y comentarios sin la empresa; la plataforma ve todo", async () => {
    const { id } = await entregado();
    await calificar(id, notas).expect(200);
    const conductores = await request(app).get("/conductores").set(auth(transportista.token));
    const calificado = (conductores.body as { calificacion: unknown }[]).find((c) => c.calificacion);
    expect(calificado?.calificacion).toEqual({ conductor: 5, servicio: 4, total: 1 });

    const delTransportista = await request(app).get("/calificaciones").set(auth(transportista.token));
    expect(delTransportista.body).toEqual([
      { id: expect.any(Number) as number, pedidoId: id, fecha: expect.any(String) as string, conductor: expect.any(String) as string, notaConductor: 5, notaServicio: 4, comentario: "Muy puntual" },
    ]);

    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    const deLaPlataforma = await request(app).get("/calificaciones").set(auth(admin.token));
    expect(deLaPlataforma.body).toMatchObject([{ pedidoId: id, empresa: "Ferretería Sur", empresaId: expect.any(Number) as number, transportista: expect.any(String) as string, transportistaId: transportista.transportistaId }]);
    const lista = await request(app).get("/admin/transportistas").set(auth(admin.token));
    expect(lista.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: transportista.transportistaId, calificacion: 4.5 })]));
  });

  it("otro transportista no ve las calificaciones ajenas y el cliente no tiene acceso", async () => {
    const { id } = await entregado();
    await calificar(id, notas).expect(200);
    const otro = await crearTransportista(app);
    expect((await request(app).get("/calificaciones").set(auth(otro.token))).body).toEqual([]);
    expect((await request(app).get("/calificaciones").set(auth(cliente.token))).status).toBe(403);
  });

  it("la plataforma ve la evolución mensual por transportista de los últimos 6 meses; nadie más", async () => {
    const hoy = new Date();
    const mesAtras = (n: number) => new Date(hoy.getFullYear(), hoy.getMonth() - n, 15);
    const [a, b, c] = [await entregado(2), await entregado(3), await entregado(4)];
    await calificar(a.id, { notaConductor: 5, notaServicio: 4 }).expect(200);
    await calificar(b.id, { notaConductor: 3, notaServicio: 2 }).expect(200);
    await calificar(c.id, { notaConductor: 1, notaServicio: 1 }).expect(200);
    await prisma.calificacion.update({ where: { pedidoId: b.id }, data: { creadaEn: mesAtras(2) } });
    await prisma.calificacion.update({ where: { pedidoId: c.id }, data: { creadaEn: mesAtras(6) } }); // fuera de la ventana

    const admin = await crearUsuario("ADMIN_PLATAFORMA");
    const r = await request(app).get("/calificaciones/evolucion").set(auth(admin.token));
    const mes = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    expect(r.body).toEqual({
      meses: [5, 4, 3, 2, 1, 0].map((n) => mes(mesAtras(n))),
      transportistas: [{ id: transportista.transportistaId, nombre: expect.any(String) as string, total: 2, conductor: 4, servicio: 3, porMes: [null, null, null, 2.5, null, 4.5] }],
    });
    expect((await request(app).get("/calificaciones/evolucion").set(auth(transportista.token))).status).toBe(403);
  });
});
