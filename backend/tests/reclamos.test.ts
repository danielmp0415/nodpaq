import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { abrirReclamo } from "../src/core/reclamos/reclamos.service.js";
import type { UsuarioSesion } from "../src/core/auth/sesion.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Pedido = { id: number; rutaId: number };
type Reclamo = { id: number; pedidoId: number; codigo: string; empresa: string; tipo: string; detalle: string; estado: string; notaResolucion: string | null };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
let plataforma: string;
beforeEach(async () => {
  cliente = await crearEmpresa(app, { razonSocial: "Ferretería Sur" });
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
  plataforma = (await crearUsuario("ADMIN_PLATAFORMA")).token;
});

async function entregado(bultosCompletos = true): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(2) }));
  const p = (r.body as { pedido: Pedido }).pedido;
  await cerrarRuta(p.rutaId, new Date());
  await request(app).post(`/pedidos/${p.id}/recogida`).set(auth(conductor)).expect(204);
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
