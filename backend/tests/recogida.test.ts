import { readdir } from "node:fs/promises";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { config } from "../src/config.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("jpeg-falso")]);

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
let pedidoId: number;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  await conTarjeta(cliente.clienteId);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido({ bultos: 4 }));
  const pedido = (r.body as { pedido: { id: number; rutaId: number } }).pedido;
  pedidoId = pedido.id;
  await cerrarRuta(pedido.rutaId, new Date());
});

const recogerCon = (campos: Record<string, string>, foto = true) => {
  const req = request(app).post(`/pedidos/${pedidoId}/recogida`).set(auth(conductor));
  for (const [k, v] of Object.entries(campos)) void req.field(k, v);
  return foto ? req.attach("foto", FOTO, "x.jpg") : req;
};
const fotos = async () => (await readdir(config.uploadsDir).catch(() => [])).length;

describe("evidencia al recoger", () => {
  it("guarda bultos, nota y foto; el cliente los ve y el correo dice cuántos", async () => {
    await recogerCon({ bultos: "3", nota: "falta una caja" }).expect(204);
    const pedido = (await request(app).get(`/pedidos/${pedidoId}`).set(auth(cliente.token))).body as { recogida: unknown };
    expect(pedido.recogida).toEqual({ bultos: 3, nota: "falta una caja", tieneFoto: true });
    expect((await request(app).get(`/pedidos/${pedidoId}/foto-recogida`).set(auth(cliente.token))).status).toBe(200);
    const correo = vi.mocked(enviarCorreo).mock.calls.map(([c]) => c).find((c) => c.asunto.startsWith("Recogimos"));
    expect(correo?.texto).toContain("Bultos recogidos: 3 de 4");
    expect(correo?.texto).toContain("falta una caja");
  });

  it("la nota llega al cliente aunque los bultos coincidan", async () => {
    vi.mocked(enviarCorreo).mockClear();
    await recogerCon({ bultos: "4", nota: "caja mojada" }, false).expect(204);
    const correo = vi.mocked(enviarCorreo).mock.calls.map(([c]) => c).find((c) => c.asunto.startsWith("Recogimos"));
    expect(correo?.texto).toContain("Nota del conductor: caja mojada");
    expect(correo?.texto).not.toContain("Bultos recogidos");
  });

  it("un conteo distinto sin nota → 400 «Explica la diferencia de bultos»", async () => {
    const r = await recogerCon({ bultos: "3" }, false);
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain("Explica la diferencia de bultos");
  });

  it("sin bultos (cola de una versión anterior) → 204 y recogida null", async () => {
    await request(app).post(`/pedidos/${pedidoId}/recogida`).set(auth(conductor)).send({}).expect(204);
    const pedido = (await request(app).get(`/pedidos/${pedidoId}`).set(auth(cliente.token))).body as { recogida: unknown };
    expect(pedido.recogida).toBeNull();
  });

  it("la foto de la recogida de otra empresa → 404", async () => {
    await recogerCon({ bultos: "4" }).expect(204);
    const otra = await crearEmpresa(app);
    expect((await request(app).get(`/pedidos/${pedidoId}/foto-recogida`).set(auth(otra.token))).status).toBe(404);
  });

  it("si el pedido ya fue recogido → 409 y no queda el archivo de la foto", async () => {
    await recogerCon({ bultos: "4" }, false).expect(204);
    const antes = await fotos();
    expect((await recogerCon({ bultos: "4" })).status).toBe(409);
    expect(await fotos()).toBe(antes);
  });
});
