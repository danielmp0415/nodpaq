import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { nuevoTokenSeguimiento, seguimientoPublico } from "../src/core/seguimiento/seguimiento-publico.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { planDeRuta } from "../src/ruteo/rutas.consultas.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("jpeg-falso")]);
type Pedido = { id: number; rutaId: number };
type Parada = { tipo: string; pedidoId: number; completadaEn: string | null; direccion: string };
type Ruta = { id: number; estado: string; paradas: Parada[] };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
let transportistaId: number;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  const t = await crearTransportista(app);
  transportistaId = t.transportistaId;
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId })).token;
});

async function crear(extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  return (r.body as { pedido: Pedido }).pedido;
}
/** `n` pedidos en la misma ruta, cerrada y con todo recogido. */
async function recogidos(n = 1): Promise<Pedido[]> {
  const pedidos: Pedido[] = [];
  for (let i = 0; i < n; i++) pedidos.push(await crear());
  await cerrarRuta(pedidos[0].rutaId, new Date());
  for (const p of pedidos) await request(app).post(`/pedidos/${p.id}/recogida`).set(auth(conductor)).expect(204);
  return pedidos;
}
const noEntregar = (id: number, cuerpo: Record<string, string> = { motivo: "AUSENTE" }, token = conductor) =>
  request(app).post(`/pedidos/${id}/no-entrega`).set(auth(token)).send(cuerpo);
const devolver = (id: number, token = conductor) =>
  request(app).post(`/pedidos/${id}/devolucion`).set(auth(token)).send({ recibidoPor: "Encargado de almacén" });
const rutaDelConductor = async (id: number) => ((await request(app).get("/rutas").set(auth(conductor))).body as Ruta[]).find((r) => r.id === id)!;
const pedido = async (id: number) => (await request(app).get(`/pedidos/${id}`).set(auth(cliente.token))).body as Record<string, unknown>;

describe("entrega fallida", () => {
  it("no entregado: EN_DEVOLUCION, parada de entrega hecha y devolución al final", async () => {
    const [p] = await recogidos();
    const r = await request(app).post(`/pedidos/${p.id}/no-entrega`).set(auth(conductor))
      .field("motivo", "RECHAZADO").field("nota", "No quiso firmar").attach("foto", FOTO, "x.jpg");
    expect(r.status).toBe(204);
    expect((await pedido(p.id)).estado).toBe("EN_DEVOLUCION");
    const ruta = await rutaDelConductor(p.rutaId);
    expect(ruta.estado).toBe("EN_CURSO");
    expect(ruta.paradas.find((x) => x.tipo === "ENTREGA")?.completadaEn).not.toBeNull();
    expect(ruta.paradas.at(-1)).toMatchObject({ tipo: "DEVOLUCION", pedidoId: p.id, completadaEn: null, direccion: nuevoPedido().origen.direccion });
  });

  it("el cliente ve el intento con su motivo y foto, y recibe el aviso", async () => {
    const [p] = await recogidos();
    await request(app).post(`/pedidos/${p.id}/no-entrega`).set(auth(conductor)).field("motivo", "AUSENTE").attach("foto", FOTO, "x.jpg").expect(204);
    expect((await pedido(p.id)).intento).toMatchObject({ motivo: "AUSENTE", nota: null, tieneFoto: true, devueltoEn: null, devueltoA: null });
    const foto = await request(app).get(`/pedidos/${p.id}/foto-intento`).set(auth(cliente.token));
    expect(foto.status).toBe(200);
    expect(await prisma.notificacion.count({ where: { pedidoId: p.id, tipo: "NO_ENTREGADO" } })).toBe(1);
    await devolver(p.id).expect(204);
    expect((await pedido(p.id)).intento).toMatchObject({ devueltoA: "Encargado de almacén", devueltoEn: expect.any(String) as string });
    expect(await prisma.notificacion.count({ where: { pedidoId: p.id, tipo: "DEVUELTO" } })).toBe(1);
  });

  it("si fallan todas las entregas, se completa, cobra y liquida una vez tras la última devolución", async () => {
    const [a, b] = await recogidos(2);
    expect(b.rutaId).toBe(a.rutaId);
    const totalAntes = (await prisma.factura.findUniqueOrThrow({ where: { pedidoId: a.id } })).total.toNumber();
    await noEntregar(a.id).expect(204);
    await noEntregar(b.id, { motivo: "DIRECCION" }).expect(204);
    await devolver(a.id).expect(204);
    expect((await rutaDelConductor(a.rutaId)).estado).toBe("EN_CURSO");
    expect(await prisma.liquidacion.count({ where: { rutaId: a.rutaId } })).toBe(0);
    await devolver(b.id).expect(204);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).estado).toBe("COMPLETADA");
    expect(await prisma.liquidacion.count({ where: { rutaId: a.rutaId } })).toBe(1);
    const factura = await prisma.factura.findUniqueOrThrow({ where: { pedidoId: a.id } });
    expect({ estado: factura.estado, total: factura.total.toNumber() }).toEqual({ estado: "PAGADA", total: totalAntes });
    expect((await pedido(a.id)).estado).toBe("DEVUELTO");
  });

  it("OTRO sin nota → 400; pedido sin recoger → 409; repetir → 409; ruta de otro conductor → 404", async () => {
    const [p] = await recogidos();
    expect((await noEntregar(p.id, { motivo: "OTRO" })).status).toBe(400);
    expect((await noEntregar(p.id, { motivo: "PERDIDO" })).status).toBe(400);
    const otro = (await crearUsuario("CONDUCTOR", { transportistaId })).token;
    expect((await noEntregar(p.id, { motivo: "AUSENTE" }, otro)).status).toBe(404);
    expect((await devolver(p.id)).status).toBe(409); // aún no se intentó entregar
    await noEntregar(p.id, { motivo: "OTRO", nota: "Portón cerrado" }).expect(204);
    expect((await noEntregar(p.id)).status).toBe(409);
    expect((await devolver(p.id, otro)).status).toBe(404);
    const sinRecoger = await crear({ fechaRecogida: fechaEnDias(3) }); // el único camión ya tiene ruta el otro día
    await cerrarRuta(sinRecoger.rutaId, new Date());
    expect((await noEntregar(sinRecoger.id)).status).toBe(409);
  });

  it("después de no entregado ya no se puede confirmar la entrega → 409", async () => {
    const [p] = await recogidos();
    await noEntregar(p.id).expect(204);
    const r = await request(app).post(`/pedidos/${p.id}/entrega`).set(auth(conductor))
      .send({ codigo: codigoEntrega(p.id), recibidoPor: "X", bultosCompletos: true });
    expect(r.status).toBe(409);
  });

  it("la parada de devolución no duplica la carga de la ruta", async () => {
    const [p] = await recogidos();
    await noEntregar(p.id).expect(204);
    const plan = await planDeRuta(p.rutaId);
    expect(plan.ocupacion.cargas).toHaveLength(1);
    expect(plan.paradas.map((x) => x.tipo)).toEqual(["RECOGIDA", "ENTREGA", "DEVOLUCION"]);
  });

  it("el enlace de seguimiento vence 24 h después del intento fallido", async () => {
    const [p] = await recogidos();
    const token = (await nuevoTokenSeguimiento(p.id))!;
    await noEntregar(p.id).expect(204);
    const { fecha } = await prisma.intentoEntrega.findUniqueOrThrow({ where: { pedidoId: p.id } });
    expect((await seguimientoPublico(token, new Date(fecha.getTime() + 23 * 3600_000))).estado).toBe("EN_DEVOLUCION");
    await expect(seguimientoPublico(token, new Date(fecha.getTime() + 25 * 3600_000))).rejects.toMatchObject({ status: 404 });
  });
});
