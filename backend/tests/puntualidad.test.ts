import request from "supertest";
import { beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { claveMes } from "../src/lib/meses.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const ahora = new Date();
const mesPasado = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 10, 12);
let empresa: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
beforeEach(async () => {
  empresa = await crearEmpresa(app);
  t = await crearTransportista(app);
  await crearCamion(app, t.token);
  await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
});

async function crear(token: string, pesoKg = 100): Promise<number> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido({ pesoKg, volumenM3: 0.5 }));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: { id: number } }).pedido.id;
}
/** La entrega se hizo `minutos` después de la hora estimada (mes pasado). Con todos los pedidos ya creados: cada uno rearma las paradas de la ruta. */
async function entregar(id: number, minutos: number, estado = "ENTREGADO") {
  await prisma.pedido.update({ where: { id }, data: { estado } });
  await prisma.paradaRuta.update({ where: { pedidoId_tipo: { pedidoId: id, tipo: "ENTREGA" } }, data: { horaEstimada: mesPasado, horaReal: new Date(mesPasado.getTime() + minutos * 60_000) } });
}
const ver = async (panel: string, token: string, mes = claveMes(mesPasado)) => (await request(app).get(`/panel/${panel}?mes=${mes}`).set(auth(token))).body as Record<string, unknown>;

it("cuenta a tiempo hasta 30 min después; las fallidas y las de otro mes no entran; los tres paneles coinciden", async () => {
  const otra = await crearEmpresa(app);
  const ids: number[] = [];
  for (const token of [empresa.token, empresa.token, empresa.token, empresa.token, otra.token]) ids.push(await crear(token));
  await entregar(ids[0], -90);
  await entregar(ids[1], 30);
  await entregar(ids[2], 31);
  await entregar(ids[3], 0, "EN_DEVOLUCION"); // se intentó a tiempo, pero no se entregó
  await entregar(ids[4], 200);

  expect(await ver("empresa", empresa.token)).toMatchObject({ puntualidad: { entregas: 3, puntualidad: 0.6667 } });
  expect(await ver("empresa", otra.token)).toMatchObject({ puntualidad: { entregas: 1, puntualidad: 0 } });
  const transportista = await prisma.transportista.findUniqueOrThrow({ where: { id: t.transportistaId } });
  expect(await ver("plataforma", (await crearUsuario("ADMIN_PLATAFORMA")).token)).toMatchObject({
    puntualidad: { entregas: 4, puntualidad: 0.5 },
    ranking: [{ id: t.transportistaId, nombre: transportista.nombre, entregas: 4, puntualidad: 0.5, calificacion: null, puntaje: 0.5 }],
  });
  expect(await ver("transportista", t.token)).toMatchObject({ puntualidad: { entregas: 4, puntualidad: 0.5 }, puntualidadPorConductor: [{ nombre: "Cond", entregas: 4, puntualidad: 0.5 }] });

  expect(await ver("empresa", empresa.token, claveMes(ahora))).toMatchObject({ puntualidad: { entregas: 0, puntualidad: null } });
  expect(await ver("transportista", (await crearTransportista(app)).token)).toMatchObject({ puntualidad: { entregas: 0, puntualidad: null }, puntualidadPorConductor: [] });
});

it("el ranking promedia calificación y puntualidad, del mejor al peor", async () => {
  const b = await crearTransportista(app);
  await crearCamion(app, b.token);
  await crearUsuario("CONDUCTOR", { transportistaId: b.transportistaId });
  const ids = [await crear(empresa.token, 6000), await crear(empresa.token, 6000)]; // no caben juntos: una ruta en cada camión
  for (const id of ids) await entregar(id, 0);
  const duenos = await Promise.all(ids.map(async (id) => (await prisma.pedido.findUniqueOrThrow({ where: { id }, select: { ruta: { select: { camion: true } } } })).ruta!.camion.transportistaId));
  expect(new Set(duenos).size).toBe(2);
  await prisma.transportista.update({ where: { id: duenos[0] }, data: { calificacion: 2 } });
  await prisma.transportista.update({ where: { id: duenos[1] }, data: { calificacion: 4.5 } });
  const { ranking } = await ver("plataforma", (await crearUsuario("ADMIN_PLATAFORMA")).token);
  expect(ranking).toMatchObject([{ id: duenos[1], calificacion: 4.5, puntaje: 0.95 }, { id: duenos[0], calificacion: 2, puntaje: 0.7 }]);
});
