import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Usuario = { token: string; id: number };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
let conductor: Usuario;
let ap: Usuario;
let pedidoId: number;
let rutaId: number;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  ap = await crearUsuario("ADMIN_PLATAFORMA");
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
  ({ id: pedidoId, rutaId } = (r.body as { pedido: { id: number; rutaId: number } }).pedido);
});

const rechazar = (token = t.token, id = rutaId) => request(app).post(`/rutas/${id}/rechazo`).set(auth(token)).send({ motivo: "El camión entra al taller" });
const asuntos = () => vi.mocked(enviarCorreo).mock.calls.map(([c]) => c);
const tipos = async (token: string) => ((await request(app).get("/notificaciones").set(auth(token))).body as { notificaciones: { tipo: string }[] }).notificaciones.map((n) => n.tipo);
const abierta = () => prisma.incidencia.findFirstOrThrow({ where: { pedidoId }, include: { tipo: true } });

describe("«No puedo hacer esta ruta» (RF-05.8)", () => {
  it("crea la incidencia, avisa a la plataforma y no a los clientes", async () => {
    await cerrarRuta(rutaId, new Date());
    vi.mocked(enviarCorreo).mockClear();
    await rechazar().expect(204);
    const i = await abierta();
    expect(i).toMatchObject({ requiereReasignacion: true, estado: "ABIERTA", detalle: "El camión entra al taller" });
    expect(i.tipo.nombre).toBe("Transportista no disponible");
    const correos = asuntos();
    expect(correos.some((c) => c.para.includes("@") && c.texto.includes("El camión entra al taller"))).toBe(true);
    const delCliente = (await prisma.usuarioCliente.findMany({ where: { empresaId: cliente.clienteId } })).map((u) => u.correo);
    expect(correos.filter((c) => delCliente.includes(c.para))).toEqual([]);
    const [ruta] = (await request(app).get("/rutas").set(auth(t.token))).body as { rechazoPendiente: boolean }[];
    expect(ruta.rechazoPendiente).toBe(true);
  });

  it("ABIERTA o EN_CURSO → 409; ya rechazada → 409; ruta ajena → 404; conductor → 403", async () => {
    expect((await rechazar()).status).toBe(409); // aún ABIERTA
    await cerrarRuta(rutaId, new Date());
    const otro = await crearTransportista(app);
    expect((await rechazar(otro.token)).status).toBe(404);
    expect((await rechazar(conductor.token)).status).toBe(403);
    await rechazar().expect(204);
    expect((await rechazar()).status).toBe(409);
    await prisma.ruta.update({ where: { id: rutaId }, data: { estado: "EN_CURSO" } });
    await prisma.incidencia.deleteMany({ where: { pedidoId } });
    expect((await rechazar()).status).toBe(409);
  });

  it("el cliente no ve el rechazo entre las incidencias de su pedido", async () => {
    await cerrarRuta(rutaId, new Date());
    await rechazar().expect(204);
    const pedido = (await request(app).get(`/pedidos/${pedidoId}`).set(auth(cliente.token))).body as { incidencias: unknown[] };
    expect(pedido.incidencias).toEqual([]);
  });

  it("el conductor no ve el tipo entre los que puede reportar ni puede usarlo", async () => {
    const lista = (await request(app).get("/tipos-incidencia").set(auth(conductor.token))).body as { nombre: string }[];
    expect(lista.map((x) => x.nombre)).not.toContain("Transportista no disponible");
    await cerrarRuta(rutaId, new Date());
    const tipo = await prisma.tipoIncidencia.findUniqueOrThrow({ where: { nombre: "Transportista no disponible" } });
    const r = await request(app).post("/incidencias").set(auth(conductor.token)).send({ pedidoId, tipoId: tipo.id, detalle: "x", requiereReasignacion: true });
    expect(r.status).toBe(400);
  });

  it("al reasignar se avisa a los dos transportistas y a los dos conductores", async () => {
    await cerrarRuta(rutaId, new Date());
    await rechazar().expect(204);
    const nuevo = await crearTransportista(app);
    const { placa } = await crearCamion(app, nuevo.token);
    const conductorNuevo = await crearUsuario("CONDUCTOR", { transportistaId: nuevo.transportistaId });
    await request(app).post(`/incidencias/${(await abierta()).id}/reasignar`).set(auth(ap.token)).send({ placa }).expect(200);
    expect(await tipos(t.token)).toContain("RUTA_QUITADA");
    expect(await tipos(conductor.token)).toContain("RUTA_QUITADA");
    expect(await tipos(nuevo.token)).toContain("RUTA_ASIGNADA");
    expect(await tipos(conductorNuevo.token)).toContain("RUTA_ASIGNADA");
  });

  it("si la plataforma la resuelve sin reasignar, el transportista recibe la nota y conserva la ruta", async () => {
    await cerrarRuta(rutaId, new Date());
    await rechazar().expect(204);
    vi.mocked(enviarCorreo).mockClear();
    await request(app).patch(`/incidencias/${(await abierta()).id}`).set(auth(ap.token)).send({ resuelta: true, nota: "No hay otro camión: haz la ruta" }).expect(200);
    expect(asuntos().some((c) => c.texto.includes("No hay otro camión: haz la ruta"))).toBe(true);
    expect(await tipos(t.token)).toContain("RECHAZO");
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
    expect(ruta.conductorId).toBe((await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: conductor.id } })).conductorId);
  });
});
