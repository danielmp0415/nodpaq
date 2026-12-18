import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Pedido = { id: number; rutaId: number | null };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
let placa: string;
let conductorId: number;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  t = await crearTransportista(app);
  ({ placa } = await crearCamion(app, t.token));
  conductorId = (await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "BJ1", licencia: "L" } })).id;
});

const marcar = (cuerpo: Record<string, unknown>, token = t.token) => request(app).post("/indisponibilidades").set(auth(token)).send(cuerpo);
const crear = (dias: number) => request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ fechaRecogida: fechaEnDias(dias) }));
const pedir = async (dias: number) => ((await crear(dias)).body as { pedido: Pedido }).pedido;
const sinCamion = async (dias: number) => expect((await crear(dias)).status).toBe(409); // «No hay un camión disponible…»

describe("días no disponibles (RF-05.7)", () => {
  it("un camión no disponible ese día no recibe la ruta; al día siguiente sí", async () => {
    await marcar({ placa, desde: fechaEnDias(3), hasta: fechaEnDias(3), motivo: "Taller" }).expect(201);
    await sinCamion(3);
    expect((await pedir(4)).rutaId).toBeTruthy();
  });

  it("un conductor no disponible no se asigna solo ni a mano", async () => {
    await marcar({ conductorId, desde: fechaEnDias(3) }).expect(201);
    await sinCamion(3);
    const otro = (await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "D", cedula: "BJ2", licencia: "L" } })).id;
    const p = await pedir(3);
    await cerrarRuta(p.rutaId!, new Date());
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: p.rutaId! } })).conductorId).toBe(otro);
    const r = await request(app).patch(`/rutas/${p.rutaId}`).set(auth(t.token)).send({ conductorId });
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toBe("El conductor no está disponible ese día");
  });

  it("con una ruta sin completar en esas fechas → 409 y nombra la ruta", async () => {
    const p = await pedir(3);
    const r = await marcar({ placa, desde: fechaEnDias(2), hasta: fechaEnDias(5) });
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toContain(`R-${String(p.rutaId).padStart(4, "0")}`);
  });

  it("sin hasta, queda fuera hasta que se borre", async () => {
    const r = await marcar({ placa, desde: fechaEnDias(2) });
    await sinCamion(30);
    const lista = (await request(app).get("/indisponibilidades").set(auth(t.token))).body as { id: number; placa: string | null; hasta: string | null }[];
    expect(lista).toEqual([expect.objectContaining({ placa, hasta: null })]);
    await request(app).delete(`/indisponibilidades/${(r.body as { id: number }).id}`).set(auth(t.token)).expect(204);
    expect((await pedir(30)).rutaId).toBeTruthy();
  });

  it("un pedido y la indisponibilidad a la vez no dejan una ruta en un camión no disponible", async () => {
    const [marca, pedido] = await Promise.all([marcar({ placa, desde: fechaEnDias(3), hasta: fechaEnDias(3) }), crear(3)]);
    expect([marca.status, pedido.status].sort()).toEqual([201, 409]); // o se marcó y no hubo camión, o hubo ruta y la marca fue 409
  });

  it("camión de otro transportista → 404; hasta anterior a desde → 400; placa y conductor a la vez → 400", async () => {
    const otro = await crearTransportista(app);
    expect((await marcar({ placa, desde: fechaEnDias(3) }, otro.token)).status).toBe(404);
    expect((await marcar({ placa, desde: fechaEnDias(3), hasta: fechaEnDias(2) })).status).toBe(400);
    expect((await marcar({ placa, conductorId, desde: fechaEnDias(3) })).status).toBe(400);
    const r = await marcar({ placa, desde: fechaEnDias(3) });
    expect((await request(app).delete(`/indisponibilidades/${(r.body as { id: number }).id}`).set(auth(otro.token))).status).toBe(404);
  });
});
