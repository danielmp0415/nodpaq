import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Pedido = { id: number; rutaId: number };
type Cuenta = { token: string; id: number };
const AQUI = { lat: 18.5, lng: -69.93 };

let a: Pedido; // empresa A
let b: Pedido; // empresa B, misma ruta
let clienteA: string;
let clienteB: string;
let clienteC: string; // empresa sin pedidos en la ruta
let transportista: string;
let otroTransportista: string;
let conductor: Cuenta;
let otroConductor: Cuenta;
let plataforma: Cuenta;

async function crear(token: string, extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}

const enviar = (token = conductor.token, rutaId = a.rutaId, cuerpo: object = AQUI) =>
  request(app).put(`/rutas/${rutaId}/posicion`).set(auth(token)).send(cuerpo);
const get = (ruta: string, token: string) => request(app).get(ruta).set(auth(token));
const recoger = (p: Pedido) => request(app).post(`/pedidos/${p.id}/recogida`).set(auth(conductor.token));
const entregar = (p: Pedido) =>
  request(app).post(`/pedidos/${p.id}/entrega`).set(auth(conductor.token)).send({ codigo: codigoEntrega(p.id), recibidoPor: "X", bultosCompletos: true });

// Dos empresas comparten la ruta; la ruta queda cerrada (PROGRAMADA) y aún no sale.
beforeEach(async () => {
  clienteA = (await crearEmpresa(app)).token;
  clienteB = (await crearEmpresa(app)).token;
  clienteC = (await crearEmpresa(app)).token;
  const t = await crearTransportista(app);
  transportista = t.token;
  const t2 = await crearTransportista(app); // sin camión: la ruta queda con t
  otroTransportista = t2.token;
  await crearCamion(app, t.token);
  conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  otroConductor = await crearUsuario("CONDUCTOR", { transportistaId: t2.transportistaId });
  plataforma = await crearUsuario("ADMIN_PLATAFORMA");
  a = await crear(clienteA);
  b = await crear(clienteB, cercano);
  expect(b.rutaId).toBe(a.rutaId);
  await cerrarRuta(a.rutaId, new Date());
});

describe("PUT /rutas/:id/posicion", () => {
  it("el conductor de la ruta en curso guarda solo la última posición", async () => {
    expect((await recoger(a)).status).toBe(204);
    expect((await enviar()).status).toBe(204);
    expect((await enviar(conductor.token, a.rutaId, { lat: 18.51, lng: -69.92 })).status).toBe(204);
    const filas = await prisma.posicionRuta.findMany();
    expect(filas).toHaveLength(1);
    expect(filas[0].lat.toNumber()).toBe(18.51);
  });

  it("las coordenadas no quedan en los logs, ni en un envío inválido", async () => {
    await recoger(a);
    const log = vi.spyOn(console, "log");
    const error = vi.spyOn(console, "error");
    await enviar();
    await enviar(conductor.token, a.rutaId, { lat: 95.123456, lng: -69.93 });
    const escrito = [...log.mock.calls, ...error.mock.calls].flat().join("\n");
    expect(escrito).toContain("/rutas/:id/posicion"); // sí se registra la petición
    expect(escrito).not.toMatch(/18\.5|69\.93|95\.12/);
    log.mockRestore();
    error.mockRestore();
  });

  it("ruta que no está en curso: 409 y no guarda nada", async () => {
    expect((await enviar()).status).toBe(409);
    expect(await prisma.posicionRuta.count()).toBe(0);
  });

  it("conductor de otra ruta o ruta inexistente: 404", async () => {
    await recoger(a);
    expect((await enviar(otroConductor.token)).status).toBe(404);
    expect((await enviar(conductor.token, 999_999)).status).toBe(404);
  });

  it("solo el conductor: otros roles reciben 403", async () => {
    await recoger(a);
    for (const token of [clienteA, transportista, plataforma.token]) expect((await enviar(token)).status).toBe(403);
  });

  it.each([
    { lat: 91, lng: 0 }, { lat: -91, lng: 0 }, { lat: 0, lng: 181 }, { lat: 0, lng: -181 },
    { lat: "18.5", lng: -69.9 }, { lat: null, lng: -69.9 }, { lng: -69.9 }, {},
  ])("coordenadas inválidas %o: 400", async (cuerpo) => {
    await recoger(a);
    expect((await enviar(conductor.token, a.rutaId, cuerpo)).status).toBe(400);
  });

  it("limita la frecuencia por conductor: el 9.º envío del minuto responde 429", async () => {
    await recoger(a);
    for (let i = 0; i < 8; i++) expect((await enviar()).status).toBe(204);
    expect((await enviar()).status).toBe(429);
  });

  it("al completar la ruta se borra la posición", async () => {
    await recoger(a);
    await recoger(b);
    await enviar();
    await entregar(a);
    expect(await prisma.posicionRuta.count()).toBe(1);
    await entregar(b);
    expect(await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).toMatchObject({ estado: "COMPLETADA" });
    expect(await prisma.posicionRuta.count()).toBe(0);
  });
});

describe("POST /rutas/:id/iniciar", () => {
  const iniciar = (token = conductor.token, rutaId = a.rutaId) => request(app).post(`/rutas/${rutaId}/iniciar`).set(auth(token));
  const estado = async () => (await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } })).estado;

  it("el conductor inicia su ruta programada: pasa a EN_CURSO y ya puede enviar su ubicación", async () => {
    const eventos = espiarEventos();
    expect((await iniciar()).status).toBe(204);
    expect(eventos()).toContainEqual(expect.objectContaining({ evento: "ruta_iniciada", ruta: a.rutaId }));
    vi.restoreAllMocks();
    expect(await estado()).toBe("EN_CURSO");
    expect((await enviar()).status).toBe(204);
    expect((await get(`/pedidos/${a.id}/posicion`, clienteA)).body).toMatchObject(AQUI); // antes de su recogida
  });

  it("iniciar dos veces no falla, y la recogida sin iniciar sigue arrancando la ruta", async () => {
    expect((await iniciar()).status).toBe(204);
    expect((await iniciar()).status).toBe(204);
    expect((await recoger(a)).status).toBe(204);
  });

  it("conductor de otra ruta o ruta inexistente: 404; otros roles: 403", async () => {
    expect((await iniciar(otroConductor.token)).status).toBe(404);
    expect((await iniciar(conductor.token, 999_999)).status).toBe(404);
    for (const token of [clienteA, transportista, plataforma.token]) expect((await iniciar(token)).status).toBe(403);
    expect(await estado()).toBe("PROGRAMADA");
  });

  it("una ruta abierta (sin cerrar) o completada no se inicia: 409", async () => {
    await recoger(a);
    await recoger(b);
    await entregar(a);
    await entregar(b);
    expect((await iniciar()).status).toBe(409);
    const abierta = await crear(clienteC, { fechaRecogida: fechaEnDias(9) }); // otra fecha: ruta nueva, aún ABIERTA, del mismo conductor
    expect((await iniciar(conductor.token, abierta.rutaId)).status).toBe(409);
  });
});

describe("GET /pedidos/:id/posicion", () => {
  it("el cliente ve solo lat, lng y la hora mientras su pedido no se entrega", async () => {
    await recoger(a);
    await enviar();
    const r = await get(`/pedidos/${b.id}/posicion`, clienteB); // B aún espera su recogida: también lo ve
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ...AQUI, actualizada: expect.any(String) as string });
    expect((await get(`/pedidos/${a.id}/posicion`, clienteA)).body).toMatchObject(AQUI);
  });

  it("pedido ajeno: 404", async () => {
    await recoger(a);
    await enviar();
    expect((await get(`/pedidos/${a.id}/posicion`, clienteB)).status).toBe(404);
    expect((await get(`/pedidos/${a.id}/posicion`, clienteC)).status).toBe(404);
  });

  it("antes de que salga la ruta o sin posición todavía: null", async () => {
    expect((await get(`/pedidos/${a.id}/posicion`, clienteA)).body).toBeNull();
    await recoger(a);
    expect((await get(`/pedidos/${a.id}/posicion`, clienteA)).body).toBeNull();
  });

  it("con su pedido entregado deja de verla, aunque la ruta siga en curso", async () => {
    await recoger(a);
    await recoger(b);
    await enviar();
    await entregar(a);
    expect((await get(`/pedidos/${a.id}/posicion`, clienteA)).body).toBeNull();
    expect((await get(`/pedidos/${b.id}/posicion`, clienteB)).body).toMatchObject(AQUI);
  });

  it("la plataforma la ve; el conductor no usa esta ruta", async () => {
    await recoger(a);
    await enviar();
    expect((await get(`/pedidos/${a.id}/posicion`, plataforma.token)).body).toMatchObject(AQUI);
    expect((await get(`/pedidos/${a.id}/posicion`, conductor.token)).status).toBe(403);
  });

  it("la hora es la del último envío, para que el cliente vea si es vieja", async () => {
    await recoger(a);
    await enviar();
    const vieja = new Date(Date.now() - 5 * 60_000);
    await prisma.posicionRuta.update({ where: { rutaId: a.rutaId }, data: { fecha: vieja } });
    const { actualizada } = (await get(`/pedidos/${a.id}/posicion`, clienteA)).body as { actualizada: string };
    expect(new Date(actualizada).getTime()).toBe(vieja.getTime());
  });
});

describe("GET /rutas/:id/posicion", () => {
  it("la ven el transportista dueño y la plataforma", async () => {
    await recoger(a);
    await enviar();
    expect((await get(`/rutas/${a.rutaId}/posicion`, transportista)).body).toMatchObject(AQUI);
    expect((await get(`/rutas/${a.rutaId}/posicion`, plataforma.token)).body).toMatchObject(AQUI);
  });

  it("otro transportista: 404; clientes y conductor: 403", async () => {
    await recoger(a);
    await enviar();
    expect((await get(`/rutas/${a.rutaId}/posicion`, otroTransportista)).status).toBe(404);
    for (const token of [clienteA, conductor.token]) expect((await get(`/rutas/${a.rutaId}/posicion`, token)).status).toBe(403);
  });

  it("ruta que no está en curso: null", async () => {
    expect((await get(`/rutas/${a.rutaId}/posicion`, transportista)).body).toBeNull();
  });
});
