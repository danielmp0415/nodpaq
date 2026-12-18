import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { abrirReclamo } from "../src/core/reclamos/reclamos.service.js";
import type { UsuarioSesion } from "../src/core/auth/sesion.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("jpeg-falso")]);
type Pedido = { id: number; rutaId: number };
type Reclamo = { id: number; pedidoId: number; codigo: string; empresa: string; tipo: string; detalle: string; estado: string; notaResolucion: string | null };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
let plataforma: string;
let transportista: string;
beforeEach(async () => {
  cliente = await crearEmpresa(app, { razonSocial: "Ferretería Sur" });
  const t = await crearTransportista(app);
  transportista = t.token;
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
  plataforma = (await crearUsuario("ADMIN_PLATAFORMA")).token;
});

async function entregado(bultosCompletos = true, dias = 2): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(dias) }));
  const p = (r.body as { pedido: Pedido }).pedido;
  await cerrarRuta(p.rutaId, new Date());
  await request(app).post(`/pedidos/${p.id}/recogida`).set(auth(conductor)).field("bultos", 1).field("nota", "Solo había una caja").attach("foto", FOTO, "x.jpg").expect(204);
  await request(app).post(`/pedidos/${p.id}/entrega`).set(auth(conductor))
    .send({ codigo: codigoEntrega(p.id), recibidoPor: "María", bultosCompletos }).expect(204);
  return p;
}
const reclamar = (id: number, cuerpo: object = { tipo: "FALTANTE", detalle: "Faltó una caja" }, token = cliente.token) =>
  request(app).post(`/pedidos/${id}/reclamo`).set(auth(token)).send(cuerpo);
const sesion = async (): Promise<UsuarioSesion> => {
  const u = await prisma.usuarioCliente.findFirstOrThrow({ where: { empresaId: cliente.clienteId } });
  return { id: u.id, tabla: "cliente", rol: "ADMIN_CLIENTE", version: u.versionSesion, clienteId: cliente.clienteId, sucursalId: u.sucursalId, transportistaId: null, conductorId: null };
};

describe("POST /pedidos/:id/reclamo", () => {
  it("el cliente abre un reclamo de su pedido entregado y lo ve en el detalle", async () => {
    const p = await entregado(false);
    expect(await prisma.reclamo.count()).toBe(0); // los bultos incompletos no abren un reclamo solo
    const r = await reclamar(p.id, { tipo: "DANO", detalle: "  Llegó una caja mojada  " });
    expect(r.status).toBe(201);
    expect((r.body as { reclamo: object }).reclamo).toMatchObject({ tipo: "DANO", detalle: "Llegó una caja mojada", estado: "ABIERTO", notaResolucion: null });
  });

  it("un segundo reclamo del mismo pedido → 409; sin entregar → 409; ajeno → 404; datos inválidos → 400", async () => {
    const p = await entregado();
    expect((await reclamar(p.id)).status).toBe(201);
    expect((await reclamar(p.id)).status).toBe(409);
    const nuevo = (await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(3) }))).body as { pedido: Pedido };
    expect((await reclamar(nuevo.pedido.id)).status).toBe(409);
    const otra = await crearEmpresa(app);
    expect((await reclamar(p.id, undefined, otra.token)).status).toBe(404);
    expect((await reclamar(p.id, { tipo: "OTRO", detalle: "" })).status).toBe(400);
    expect((await reclamar(p.id, { tipo: "ROBO", detalle: "x" })).status).toBe(400);
    expect((await reclamar(p.id, undefined, conductor)).status).toBe(403);
  });

  it("hasta 72 h después de la entrega; a las 73 h → 409", async () => {
    const p = await entregado();
    const { confirmadaEn } = await prisma.entrega.findUniqueOrThrow({ where: { pedidoId: p.id } });
    const datos = { pedidoId: p.id, tipo: "FALTANTE" as const, detalle: "Faltó una caja" };
    await expect(abrirReclamo(await sesion(), datos, new Date(confirmadaEn.getTime() + 73 * 3_600_000))).rejects.toMatchObject({ status: 409 });
    await expect(abrirReclamo(await sesion(), datos, new Date(confirmadaEn.getTime() + 71 * 3_600_000))).resolves.toBeTruthy();
  });
});

describe("reclamos de la plataforma", () => {
  it("lista los abiertos, los resuelve con una nota y el cliente la ve; resolver dos veces → 409", async () => {
    const p = await entregado();
    await reclamar(p.id);
    const lista = await request(app).get("/reclamos?abiertos=true").set(auth(plataforma));
    expect(lista.status).toBe(200);
    const [rec] = lista.body as Reclamo[];
    expect(rec).toMatchObject({ pedidoId: p.id, codigo: `PED-${String(p.id).padStart(4, "0")}`, empresa: "Ferretería Sur", tipo: "FALTANTE", estado: "ABIERTO" });

    const res = await request(app).patch(`/reclamos/${rec.id}`).set(auth(plataforma)).send({ nota: "Se repuso la caja" });
    expect(res.status).toBe(200);
    expect((await request(app).patch(`/reclamos/${rec.id}`).set(auth(plataforma)).send({ nota: "x" })).status).toBe(409);
    expect((await request(app).patch(`/reclamos/${rec.id}`).set(auth(plataforma)).send({})).status).toBe(400);
    expect(((await request(app).get("/reclamos?abiertos=true").set(auth(plataforma))).body as Reclamo[])).toHaveLength(0);

    const detalle = await request(app).get(`/pedidos/${p.id}`).set(auth(cliente.token));
    expect(detalle.body).toMatchObject({ reclamo: { estado: "RESUELTO", notaResolucion: "Se repuso la caja", resueltoEn: expect.any(String) as string } });
  });

  it("solo la plataforma lista y resuelve; el panel cuenta los abiertos", async () => {
    const p = await entregado();
    await reclamar(p.id);
    expect((await request(app).get("/reclamos").set(auth(cliente.token))).status).toBe(403);
    expect((await request(app).patch("/reclamos/1").set(auth(cliente.token)).send({ nota: "x" })).status).toBe(403);
    const panel = await request(app).get("/panel/plataforma").set(auth(plataforma));
    expect((panel.body as { reclamosAbiertos: number }).reclamosAbiertos).toBe(1);
  });
});

describe("reclamos del transportista (RF-02.11)", () => {
  const listar = (token = transportista) => request(app).get("/reclamos").set(auth(token));
  const responder = (id: number, token = transportista, texto = "El cliente recibió dos cajas: hay foto") =>
    request(app).patch(`/reclamos/${id}/respuesta`).set(auth(token)).send({ texto });

  it("el transportista ve solo los reclamos de sus rutas, con la evidencia de la recogida y la entrega", async () => {
    const p = await entregado(false);
    await reclamar(p.id);
    const [rec] = (await listar()).body as (Reclamo & { recogida: object; entrega: object; respuesta: null })[];
    expect(rec).toMatchObject({
      pedidoId: p.id, respuesta: null,
      recogida: { bultos: 1, nota: "Solo había una caja", tieneFoto: true }, entrega: { bultosCompletos: false, tieneFoto: false },
    });
    const otro = await crearTransportista(app);
    expect((await listar(otro.token)).body).toEqual([]);
    expect((await listar(conductor)).status).toBe(403);
  });

  it("responde una vez; la segunda → 409; un reclamo resuelto → 409; uno ajeno → 404", async () => {
    const p = await entregado();
    await reclamar(p.id);
    const [{ id }] = (await listar()).body as Reclamo[];
    expect((await responder(id, transportista, "")).status).toBe(400);
    expect((await responder(id, (await crearTransportista(app)).token)).status).toBe(404);
    expect((await responder(id, plataforma)).status).toBe(403);
    expect((await responder(id)).status).toBe(204);
    expect((await responder(id)).status).toBe(409);
    const [visto] = (await request(app).get("/reclamos").set(auth(plataforma))).body as { respuesta: { texto: string; en: string } }[];
    expect(visto.respuesta).toEqual({ texto: "El cliente recibió dos cajas: hay foto", en: expect.any(String) as string });

    const q = await entregado(true, 4);
    await reclamar(q.id);
    const segundo = ((await listar()).body as Reclamo[]).find((r) => r.pedidoId === q.id)!;
    await request(app).patch(`/reclamos/${segundo.id}`).set(auth(plataforma)).send({ nota: "Listo" }).expect(200);
    expect((await responder(segundo.id)).status).toBe(409);
  });

  it("la respuesta no llega al cliente", async () => {
    const p = await entregado();
    await reclamar(p.id);
    const [{ id }] = (await listar()).body as Reclamo[];
    await responder(id).expect(204);
    const pedido = (await request(app).get(`/pedidos/${p.id}`).set(auth(cliente.token))).body as { reclamo: object };
    expect(pedido.reclamo).not.toHaveProperty("respuesta");
  });

  it("al abrir un reclamo se avisa por correo al transportista", async () => {
    const p = await entregado();
    vi.mocked(enviarCorreo).mockClear();
    await reclamar(p.id);
    const correo = vi.mocked(enviarCorreo).mock.calls.map(([c]) => c).find((c) => c.asunto.includes("Reclamo"));
    expect(correo?.texto).toContain("Faltó una caja");
    const tipos = ((await request(app).get("/notificaciones").set(auth(transportista))).body as { notificaciones: { tipo: string }[] }).notificaciones.map((n) => n.tipo);
    expect(tipos).toContain("RECLAMO");
  });

  it("la foto de la recogida la ven la plataforma y el transportista dueño; la de un reclamo ajeno → 404", async () => {
    const p = await entregado();
    await reclamar(p.id);
    const [{ id }] = (await listar()).body as Reclamo[];
    const foto = (token: string, momento = "recogida") => request(app).get(`/reclamos/${id}/foto/${momento}`).set(auth(token));
    expect((await foto(transportista)).status).toBe(200);
    expect((await foto(plataforma)).status).toBe(200);
    expect((await foto(transportista, "entrega")).status).toBe(404); // sin foto
    expect((await foto(transportista, "otra")).status).toBe(400);
    expect((await foto((await crearTransportista(app)).token)).status).toBe(404);
    expect((await foto(cliente.token)).status).toBe(403);
  });
});
