import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { horaLocal } from "../src/notificaciones/notificaciones.service.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Pedido = { id: number; rutaId: number };
type Opcion = { placa: string; transportista: string; capacidadPesoKg: number; capacidadVolumenM3: number; conductorLibre: { id: number; nombre: string } };
type Conductor = { token: string; id: number; conductorId: number };

let a: Pedido;
let b: Pedido;
let c: Pedido;
let rutaId: number;
let placaVieja: string;
let conductorViejo: Conductor;
let ap: { token: string; id: number };
let at: string;
let incId: number;
let ahora: Date;

async function crear(token: string, extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}

async function conductor(transportistaId: number): Promise<Conductor> {
  const u = await crearUsuario("CONDUCTOR", { transportistaId });
  const { conductorId } = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: u.id } });
  return { ...u, conductorId: conductorId! };
}

// Ruta EN_CURSO que salió hoy a las 11:00 con 3 pedidos (1000 kg c/u): el de A ya entregado, los dos de B pendientes.
beforeEach(async () => {
  const hoy = new Date();
  vi.useFakeTimers({ toFake: ["Date"] });
  ahora = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12);
  vi.setSystemTime(ahora);
  const clienteA = await crearEmpresa(app);
  const clienteB = await crearEmpresa(app);
  const t = await crearTransportista(app);
  at = t.token;
  placaVieja = (await crearCamion(app, t.token)).placa;
  conductorViejo = await conductor(t.transportistaId);
  ap = await crearUsuario("ADMIN_PLATAFORMA");
  a = await crear(clienteA.token);
  b = await crear(clienteB.token, cercano);
  c = await crear(clienteB.token, cercano);
  rutaId = a.rutaId;
  await cerrarRuta(rutaId, ahora);
  await request(app).post(`/pedidos/${a.id}/recogida`).set(auth(conductorViejo.token));
  await request(app).post(`/pedidos/${a.id}/entrega`).set(auth(conductorViejo.token)).send({ codigo: codigoEntrega(a.id), recibidoPor: "X", bultosCompletos: true });
  await prisma.ruta.update({ where: { id: rutaId }, data: { fechaSalida: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 11) } });
  const inc = await request(app).post("/incidencias").set(auth(conductorViejo.token)).send({ pedidoId: b.id, tipoId: 2, detalle: "Avería", requiereReasignacion: true });
  incId = (inc.body as { id: number }).id;
  vi.mocked(enviarCorreo).mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Otra flota: dos camiones que sirven (uno justo para lo que falta), uno chico, uno ocupado hoy y uno de un transportista pendiente. */
async function flota() {
  const t2 = await crearTransportista(app);
  const cond = await conductor(t2.transportistaId);
  const grande = await crearCamion(app, t2.token, { capacidadPesoKg: 9000 });
  const justo = await crearCamion(app, t2.token, { capacidadPesoKg: 2500 });
  const chico = await crearCamion(app, t2.token, { capacidadPesoKg: 1500 });
  const ocupado = await crearCamion(app, t2.token, { capacidadPesoKg: 9500 });
  const otro = await prisma.conductor.create({ data: { transportistaId: t2.transportistaId, nombre: "Otro", cedula: "99900000000", licencia: "L" } });
  const dia = { origenProvincia: "A", destinoProvincia: "B", fechaSalida: new Date(ahora.getTime() + 3600_000), llegadaEstimada: ahora, tarifaKg: 1, tarifaM3: 1, estado: "PROGRAMADA" };
  await prisma.ruta.create({ data: { ...dia, camionPlaca: ocupado.placa, conductorId: otro.id } });
  const t3 = await crearTransportista(app, { aprobado: false });
  await conductor(t3.transportistaId);
  await crearCamion(app, t3.token, { capacidadPesoKg: 9900 });
  const nombre = (await prisma.transportista.findUniqueOrThrow({ where: { id: t2.transportistaId } })).nombre;
  return { cond, grande, justo, chico, nombre };
}

const get = (ruta: string, token = ap.token) => request(app).get(ruta).set(auth(token));
const reasignar = (placa: string, id = incId, token = ap.token) => request(app).post(`/incidencias/${id}/reasignar`).set(auth(token)).send({ placa });
const paradas = () => prisma.paradaRuta.findMany({ where: { pedidoId: { in: [a.id, b.id, c.id] } }, orderBy: { orden: "asc" } });

describe("GET /incidencias/:id/camiones", () => {
  it("excluye el actual, los ocupados ese día, los sin capacidad y los de transportistas no aprobados; cuenta solo la carga sin entregar", async () => {
    const f = await flota();
    const r = await get(`/incidencias/${incId}/camiones`);
    expect(r.status).toBe(200);
    const libre = { id: f.cond.conductorId, nombre: "Cond" };
    expect(r.body).toEqual([
      { placa: f.grande.placa, transportista: f.nombre, capacidadPesoKg: 9000, capacidadVolumenM3: 30, conductorLibre: libre },
      { placa: f.justo.placa, transportista: f.nombre, capacidadPesoKg: 2500, capacidadVolumenM3: 30, conductorLibre: libre },
    ]);
  });

  it("al reasignar, un EN_DEVOLUCION cuenta como carga y un DEVUELTO no", async () => {
    const f = await flota();
    const placas = async () => ((await get(`/incidencias/${incId}/camiones`)).body as { placa: string }[]).map((o) => o.placa);
    await prisma.pedido.update({ where: { id: a.id }, data: { estado: "EN_DEVOLUCION" } });
    expect(await placas()).toEqual([f.grande.placa]); // 3000 kg: ya no cabe en el justo
    await prisma.pedido.update({ where: { id: a.id }, data: { estado: "DEVUELTO" } });
    expect(await placas()).toEqual([f.grande.placa, f.justo.placa]);
  });

  it("inexistente → 404; id inválido → 400; otro rol → 403", async () => {
    const r = await get("/incidencias/9999/camiones");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "Incidencia no encontrada" });
    expect((await get("/incidencias/abc/camiones")).status).toBe(400);
    expect((await get(`/incidencias/${incId}/camiones`, at)).status).toBe(403);
  });
});

describe("POST /incidencias/:id/reasignar", () => {
  it("mueve la ruta al camión nuevo, recalcula solo las paradas pendientes y avisa a los afectados", async () => {
    const f = await flota();
    const antes = await paradas();
    const opciones = (await get(`/incidencias/${incId}/camiones`)).body as Opcion[];
    const eventos = espiarEventos();
    const r = await reasignar(opciones[0].placa);
    expect(r.status).toBe(200);
    expect(eventos()).toContainEqual(expect.objectContaining({ evento: "camion_reasignado", incidencia: incId, ruta: rutaId, placa: opciones[0].placa }));
    const correoCond = (await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: f.cond.id } })).correo;
    expect(r.body).toMatchObject({
      id: incId, placa: f.grande.placa, transportista: f.nombre, conductor: { nombre: "Cond", email: correoCond },
      estado: "EN_PROCESO", resueltaEn: null, notaResolucion: `Reasignada: camión ${placaVieja} → ${f.grande.placa}`,
    });
    expect(r.body).not.toHaveProperty("reasignadaA");
    expect((await prisma.incidencia.findUniqueOrThrow({ where: { id: incId } })).adminId).toBe(ap.id);
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
    expect(ruta).toMatchObject({ camionPlaca: f.grande.placa, conductorId: f.cond.conductorId });

    const despues = await paradas();
    const minimo = ahora.getTime() + 60 * 60_000;
    for (const [i, p] of despues.entries()) {
      if (p.pedidoId === a.id) expect(p).toEqual(antes[i]);
      else expect(p.horaEstimada!.getTime()).toBeGreaterThanOrEqual(minimo);
    }
    expect(ruta.llegadaEstimada.getTime()).toBeGreaterThan(Math.max(...despues.filter((p) => p.pedidoId !== a.id).map((p) => p.horaEstimada!.getTime())));

    // A los clientes; los avisos al transportista y a los conductores (RF-05.8) se prueban en rechazo.test.ts.
    const llamadas = vi.mocked(enviarCorreo).mock.calls.map((x) => x[0]).filter((x) => x.asunto.startsWith("Cambio de camión"));
    const pad = (id: number) => String(id).padStart(4, "0");
    expect(llamadas.map((x) => x.asunto).sort()).toEqual([`Cambio de camión en tu pedido PED-${pad(b.id)}`, `Cambio de camión en tu pedido PED-${pad(c.id)}`].sort());
    const creadorB = (await prisma.pedido.findUniqueOrThrow({ where: { id: b.id }, include: { creadoPor: true } })).creadoPor.correo;
    for (const x of llamadas) {
      expect(x.para).toBe(creadorB);
      expect(x.texto).toContain(f.grande.placa);
      expect(x.texto).toMatch(/Nueva hora estimada de recogida: \d\d:\d\d/);
    }
    expect((await prisma.notificacion.findMany({ where: { tipo: "CAMBIO_CAMION" } })).map((n) => n.pedidoId).sort()).toEqual([b.id, c.id].sort());

    const ids = async (token: string) => ((await get("/rutas", token)).body as { id: number }[]).map((x) => x.id);
    expect(await ids(f.cond.token)).toEqual([rutaId]);
    expect(await ids(conductorViejo.token)).toEqual([]);
  });

  it("la parada de devolución pendiente recibe hora nueva al reasignar", async () => {
    const f = await flota();
    await prisma.pedido.update({ where: { id: a.id }, data: { estado: "EN_DEVOLUCION" } });
    const orden = Math.max(...(await paradas()).map((p) => p.orden)) + 1;
    await prisma.paradaRuta.create({ data: { pedidoId: a.id, tipo: "DEVOLUCION", orden } });
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    const devolucion = (await paradas()).find((p) => p.tipo === "DEVOLUCION")!;
    expect(devolucion.horaEstimada).not.toBeNull();
  });

  it("una ruta que aún no sale conserva su día: las horas pendientes parten de la salida programada", async () => {
    const f = await flota();
    const salida = new Date(ahora.getTime() + 864e5);
    await prisma.ruta.update({ where: { id: rutaId }, data: { estado: "PROGRAMADA", fechaSalida: salida } });
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    for (const p of (await paradas()).filter((x) => x.pedidoId !== a.id)) expect(p.horaEstimada!.getTime()).toBeGreaterThanOrEqual(salida.getTime());
  });

  it("un pedido EN_TRANSITO recibe la nueva hora de su entrega y su recogida hecha no cambia", async () => {
    const f = await flota();
    expect((await request(app).post(`/pedidos/${b.id}/recogida`).set(auth(conductorViejo.token))).status).toBe(204);
    const recogida = () => prisma.paradaRuta.findUniqueOrThrow({ where: { pedidoId_tipo: { pedidoId: b.id, tipo: "RECOGIDA" } } });
    const antes = await recogida();
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    expect(await recogida()).toEqual(antes);
    const entrega = await prisma.paradaRuta.findUniqueOrThrow({ where: { pedidoId_tipo: { pedidoId: b.id, tipo: "ENTREGA" } } });
    const correo = vi.mocked(enviarCorreo).mock.calls.map((x) => x[0]).find((x) => x.asunto === `Cambio de camión en tu pedido PED-${String(b.id).padStart(4, "0")}`);
    expect(correo?.texto).toContain(`Nueva hora estimada de entrega: ${horaLocal(entrega.horaEstimada!)}`);
  });

  it("una reasignación que rompe la ventana de entrega se guarda igual y el correo dice la hora nueva", async () => {
    const f = await flota();
    expect((await request(app).post(`/pedidos/${b.id}/recogida`).set(auth(conductorViejo.token))).status).toBe(204);
    const finVentana = new Date(ahora.getTime() - 30 * 60_000); // ya pasó: no se puede cumplir
    await prisma.pedido.update({ where: { id: b.id }, data: { entregaInicio: new Date(ahora.getTime() - 90 * 60_000), entregaFin: finVentana } });
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    const entrega = await prisma.paradaRuta.findUniqueOrThrow({ where: { pedidoId_tipo: { pedidoId: b.id, tipo: "ENTREGA" } } });
    expect(entrega.horaEstimada!.getTime()).toBeGreaterThan(finVentana.getTime());
    const correo = vi.mocked(enviarCorreo).mock.calls.map((x) => x[0]).find((x) => x.asunto === `Cambio de camión en tu pedido PED-${String(b.id).padStart(4, "0")}`);
    expect(correo?.texto).toContain(`Nueva hora estimada de entrega: ${horaLocal(entrega.horaEstimada!)}`);
  });

  it("resolver después de reasignar conserva la nota de la reasignación (con y sin nota nueva)", async () => {
    const f = await flota();
    const nota = `Reasignada: camión ${placaVieja} → ${f.grande.placa}`;
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    const resolver = (id: number, cuerpo: object) => request(app).patch(`/incidencias/${id}`).set(auth(ap.token)).send(cuerpo);
    expect((await resolver(incId, { resuelta: true, nota: "Llegó todo" })).body).toMatchObject({ estado: "RESUELTA", notaResolucion: `${nota} · Llegó todo` });
    const otra = await prisma.incidencia.create({ data: { tipoId: 1, pedidoId: c.id, detalle: "x", estado: "EN_PROCESO", notaResolucion: nota } });
    expect((await resolver(otra.id, { resuelta: true })).body).toMatchObject({ estado: "RESUELTA", notaResolucion: nota });
    const larga = await prisma.incidencia.create({ data: { tipoId: 1, pedidoId: c.id, detalle: "x", estado: "EN_PROCESO", notaResolucion: nota } });
    expect(((await resolver(larga.id, { resuelta: true, nota: "y".repeat(255) })).body as { notaResolucion: string }).notaResolucion).toHaveLength(255);
  });

  it("si el correo falla la reasignación queda y el log no lleva correos", async () => {
    const f = await flota();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("SMTP down"));
    expect((await reasignar(f.justo.placa)).status).toBe(200);
    expect(log.mock.calls.filter((c) => String(c[0]).includes("cambio de camión"))).toHaveLength(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
    expect(await prisma.notificacion.count({ where: { tipo: "CAMBIO_CAMION" } })).toBe(0);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } })).camionPlaca).toBe(f.justo.placa);
    vi.mocked(enviarCorreo).mockResolvedValue(undefined);
  });

  it("camión que no está en las opciones → 409 y la ruta no cambia; placa vacía → 400", async () => {
    const f = await flota();
    const antes = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
    for (const placa of [f.chico.placa, placaVieja, "NOEXISTE"]) {
      const r = await reasignar(placa);
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ error: "El camión no tiene espacio o ya tiene ruta ese día" });
    }
    expect((await reasignar(" ")).status).toBe(400);
    expect(await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } })).toEqual(antes);
    expect((await prisma.incidencia.findUniqueOrThrow({ where: { id: incId } })).estado).toBe("ABIERTA");
  });

  it("reasignar dos veces o una resuelta → 409; ruta no reasignable → 409; inexistente → 404; otro rol → 403", async () => {
    const f = await flota();
    expect((await reasignar(f.grande.placa, incId, at)).status).toBe(403);
    expect((await reasignar(f.grande.placa, 9999)).status).toBe(404);
    expect((await reasignar(f.grande.placa)).status).toBe(200);
    const otra = await reasignar(f.justo.placa);
    expect(otra.status).toBe(409);
    expect(otra.body).toEqual({ error: "La incidencia ya fue reasignada o resuelta" });
    const resuelta = await prisma.incidencia.create({ data: { tipoId: 1, pedidoId: c.id, detalle: "x", estado: "RESUELTA" } });
    expect((await reasignar(f.justo.placa, resuelta.id)).status).toBe(409);
    const suelta = await prisma.incidencia.create({ data: { tipoId: 1, detalle: "Sin pedido", estado: "ABIERTA" } });
    const sinRuta = await reasignar(f.justo.placa, suelta.id);
    expect(sinRuta.status).toBe(409);
    expect(sinRuta.body).toEqual({ error: "La ruta no admite reasignación" });
    await prisma.ruta.update({ where: { id: rutaId }, data: { estado: "COMPLETADA" } });
    const nueva = await prisma.incidencia.create({ data: { tipoId: 1, pedidoId: c.id, detalle: "x", estado: "ABIERTA" } });
    expect((await reasignar(f.justo.placa, nueva.id)).body).toEqual({ error: "La ruta no admite reasignación" });
  });

  it("dos reasignaciones simultáneas: una 200 y otra 409", async () => {
    const f = await flota();
    const r = await Promise.all([reasignar(f.grande.placa), reasignar(f.justo.placa)]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
  });
});
