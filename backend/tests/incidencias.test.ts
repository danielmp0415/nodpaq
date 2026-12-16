import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Pedido = { id: number; rutaId: number };
type Incidencia = { id: number; estado: string; resueltaEn: string | null };

let a: Pedido;
let b: Pedido;
let at: string;
let conductor: { token: string; id: number };
let ap: { token: string; id: number };
let clienteA: Awaited<ReturnType<typeof crearEmpresa>>;
let placa: string;

async function crear(token: string, extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}

// Dos empresas en la misma ruta; el pedido de la A ya se entregó.
beforeEach(async () => {
  vi.mocked(enviarCorreo).mockClear();
  clienteA = await crearEmpresa(app);
  const clienteB = await crearEmpresa(app);
  const t = await crearTransportista(app);
  at = t.token;
  placa = (await crearCamion(app, t.token)).placa;
  conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  ap = await crearUsuario("ADMIN_PLATAFORMA");
  a = await crear(clienteA.token);
  b = await crear(clienteB.token, cercano);
  await cerrarRuta(a.rutaId, new Date());
  await request(app).post(`/pedidos/${a.id}/recogida`).set(auth(conductor.token));
  await request(app).post(`/pedidos/${a.id}/entrega`).set(auth(conductor.token)).send({ codigo: codigoEntrega(a.id), recibidoPor: "X", bultosCompletos: true });
  vi.mocked(enviarCorreo).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const reportar = (extra: Record<string, unknown> = {}, token = conductor.token) =>
  request(app).post("/incidencias").set(auth(token)).send({ pedidoId: b.id, tipoId: 2, detalle: "Se pinchó una goma", requiereReasignacion: true, ...extra });
const get = (ruta: string, token: string) => request(app).get(ruta).set(auth(token));
const resolver = (id: number, cuerpo: object = { resuelta: true, nota: "Goma cambiada" }, token = ap.token) =>
  request(app).patch(`/incidencias/${id}`).set(auth(token)).send(cuerpo);

describe("POST /incidencias", () => {
  it("guarda la incidencia y avisa a los admins de plataforma y a los clientes con pedidos sin entregar (no a los ya entregados)", async () => {
    const eventos = espiarEventos();
    const r = await reportar({ lat: 18.5, lng: -69.9 });
    expect(r.status).toBe(201);
    expect(eventos()).toContainEqual(expect.objectContaining({ evento: "incidencia_reportada", incidencia: (r.body as { id: number }).id, pedido: b.id, cuenta: `transportista:${conductor.id}` }));
    const usuarioConductor = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: conductor.id } });
    expect(r.body).toEqual({
      id: expect.any(Number) as number, tipo: { id: 2, nombre: "Avería del vehículo" }, pedidoId: b.id, rutaId: b.rutaId, placa,
      transportista: expect.stringContaining("Transportes") as string, conductor: { nombre: "Cond", email: usuarioConductor.correo },
      detalle: "Se pinchó una goma", requiereReasignacion: true, estado: "ABIERTA", paradasPendientes: 2, clientesAfectados: 1,
      creadaEn: expect.any(String) as string, resueltaEn: null, notaResolucion: null,
    });
    const guardada = await prisma.incidencia.findUniqueOrThrow({ where: { id: (r.body as Incidencia).id } });
    expect(guardada).toMatchObject({ adminId: null, estado: "ABIERTA" });
    expect(guardada.lat?.toNumber()).toBe(18.5);
    const admin = await prisma.usuarioAdmin.findUniqueOrThrow({ where: { id: ap.id } });
    const creadorB = await prisma.pedido.findUniqueOrThrow({ where: { id: b.id }, include: { creadoPor: true } });
    const llamadas = vi.mocked(enviarCorreo).mock.calls.map((c) => c[0]);
    expect(llamadas.map((c) => c.para).sort()).toEqual([admin.correo, creadorB.creadoPor.correo].sort());
    const ruta = `R-${String(b.rutaId).padStart(4, "0")}`;
    for (const c of llamadas) {
      expect(c.asunto).toBe(`Incidencia en la ruta ${ruta}: Avería del vehículo`);
      expect(c.texto).toContain("Se pinchó una goma");
      expect(c.texto).toContain("Te avisaremos la nueva hora");
    }
    expect((await prisma.notificacion.findMany({ where: { tipo: "INCIDENCIA" } })).map((n) => n.pedidoId)).toEqual([b.id]);
  });

  it("pedido de una ruta ajena → 404; tipo inválido → 400; datos inválidos → 400; ADMIN_CLIENTE → 403", async () => {
    const t2 = await crearTransportista(app);
    const otro = await crearUsuario("CONDUCTOR", { transportistaId: t2.transportistaId });
    const ajena = await reportar({}, otro.token);
    expect(ajena.status).toBe(404);
    expect(ajena.body).toEqual({ error: "Pedido no encontrado" });
    const tipo = await reportar({ tipoId: 99 });
    expect(tipo.status).toBe(400);
    expect(tipo.body).toEqual({ error: "Tipo de incidencia inválido" });
    for (const extra of [{ detalle: " " }, { detalle: "x".repeat(501) }, { lat: 91 }, { lng: -181 }, { requiereReasignacion: "si" }]) {
      expect((await reportar(extra)).status).toBe(400);
    }
    expect((await reportar({}, clienteA.token)).status).toBe(403);
    expect((await get("/incidencias", clienteA.token)).status).toBe(403);
    expect(await prisma.incidencia.count()).toBe(0);
  });

  it("si el correo falla la incidencia queda guardada y el log no lleva correos", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("SMTP down"));
    expect((await reportar()).status).toBe(201);
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
    expect(await prisma.notificacion.count({ where: { tipo: "INCIDENCIA" } })).toBe(0);
    vi.mocked(enviarCorreo).mockResolvedValue(undefined);
  });
});

describe("GET /incidencias", () => {
  it("AT y AP la ven con paradasPendientes y clientesAfectados; su conductor también; otro transportista no", async () => {
    const { id } = (await reportar()).body as Incidencia;
    for (const token of [at, ap.token, conductor.token]) {
      const r = await get("/incidencias", token);
      expect(r.status).toBe(200);
      expect(r.body).toEqual([expect.objectContaining({ id, paradasPendientes: 2, clientesAfectados: 1 })]);
    }
    const t2 = await crearTransportista(app);
    expect((await get("/incidencias", t2.token)).body).toEqual([]);
  });

  it("una incidencia sin pedido no rompe la lista: campos de ruta nulos y conteos en 0", async () => {
    const suelta = await prisma.incidencia.create({ data: { tipoId: 1, detalle: "Sin pedido", estado: "ABIERTA" } });
    const r = await get("/incidencias", ap.token);
    expect(r.status).toBe(200);
    expect(r.body).toEqual([expect.objectContaining({
      id: suelta.id, pedidoId: null, rutaId: null, placa: null, transportista: null, conductor: null, paradasPendientes: 0, clientesAfectados: 0,
    })]);
  });

  it("ordena de la más reciente a la más antigua, con consultas en lote", async () => {
    const primera = (await reportar()).body as Incidencia;
    const segunda = (await reportar({ tipoId: 1 })).body as Incidencia;
    const paradas = vi.spyOn(prisma.paradaRuta, "findMany");
    expect(((await get("/incidencias", ap.token)).body as Incidencia[]).map((i) => i.id)).toEqual([segunda.id, primera.id]);
    expect(paradas).toHaveBeenCalledTimes(1);
  });
});

describe("PATCH /incidencias/:id", () => {
  it("ADMIN_PLATAFORMA la resuelve, sale de ?abiertas=true y resolver de nuevo no la cambia", async () => {
    const { id } = (await reportar()).body as Incidencia;
    const abierta = (await reportar({ tipoId: 1 })).body as Incidencia;
    const r = await resolver(id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id, estado: "RESUELTA", resueltaEn: expect.any(String) as string, notaResolucion: "Goma cambiada" });
    expect((await prisma.incidencia.findUniqueOrThrow({ where: { id } })).adminId).toBe(ap.id);
    expect(((await get("/incidencias?abiertas=true", ap.token)).body as Incidencia[]).map((i) => i.id)).toEqual([abierta.id]);
    expect(((await get("/incidencias?abiertas=false", ap.token)).body as Incidencia[])).toHaveLength(2);
    const otraVez = await resolver(id, { resuelta: true, nota: "Otra" });
    expect(otraVez.body).toEqual(r.body);
  });

  it("inexistente → 404; cuerpo inválido → 400; solo ADMIN_PLATAFORMA", async () => {
    const { id } = (await reportar()).body as Incidencia;
    const r = await resolver(9999);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "Incidencia no encontrada" });
    expect((await resolver(id, { resuelta: false })).status).toBe(400);
    expect((await resolver(id, undefined, at)).status).toBe(403);
  });
});

describe("GET /tipos-incidencia", () => {
  it("CO y AP ven el catálogo ordenado; otros roles → 403", async () => {
    const r = await get("/tipos-incidencia", conductor.token);
    expect(r.status).toBe(200);
    expect((r.body as { id: number }[]).map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
    expect((r.body as object[])[0]).toEqual({ id: 1, nombre: "Retraso", descripcion: "La carga llegará después de la hora estimada" });
    expect((await get("/tipos-incidencia", ap.token)).status).toBe(200);
    expect((await get("/tipos-incidencia", at)).status).toBe(403);
  });
});
