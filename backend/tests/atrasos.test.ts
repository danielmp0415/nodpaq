import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { firmarToken, type UsuarioSesion } from "../src/core/auth/sesion.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { avisarRutasAtrasadas } from "../src/ruteo/atrasos.service.js";
import { proveedorHaversine } from "../src/ruteo/distancias.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const masMinutos = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

let conductor: string;
let rutaId: number;
let pedidoId: number;
let salida: Date;
beforeEach(async () => {
  vi.mocked(enviarCorreo).mockReset().mockResolvedValue(undefined);
  const cliente = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
  await crearUsuario("ADMIN_PLATAFORMA");
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
  ({ id: pedidoId, rutaId } = (r.body as { pedido: { id: number; rutaId: number } }).pedido);
  await cerrarRuta(rutaId, new Date());
  salida = (await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } })).fechaSalida;
});
afterEach(() => vi.useRealTimers());

const asuntos = () => vi.mocked(enviarCorreo).mock.calls.map(([c]) => c.asunto);
const horas = async () => (await prisma.paradaRuta.findMany({ where: { pedidoId }, orderBy: { orden: "asc" } })).map((p) => p.horaEstimada!.getTime());
/** Pone el reloj en `ahora` y devuelve el token del conductor firmado a esa hora (el de antes ya habría vencido). */
function relojEn(ahora: Date): string {
  vi.useFakeTimers({ toFake: ["Date"], now: ahora });
  const { iat, exp, ...sesion } = jwt.decode(conductor) as UsuarioSesion & { iat: number; exp: number };
  expect(exp).toBeGreaterThan(iat);
  return firmarToken(sesion);
}
const iniciarA = (ahora: Date) => request(app).post(`/rutas/${rutaId}/iniciar`).set(auth(relojEn(ahora)));
const recogerA = (ahora: Date) => request(app).post(`/pedidos/${pedidoId}/recogida`).set(auth(relojEn(ahora))).send({ bultos: 10 });

describe("rutas atrasadas", () => {
  it("avisa una sola vez, al transportista, al conductor, a la plataforma y al cliente", async () => {
    expect(await avisarRutasAtrasadas(masMinutos(salida, 59))).toBe(0);
    expect(await avisarRutasAtrasadas(masMinutos(salida, 61))).toBe(1);
    expect(await avisarRutasAtrasadas(masMinutos(salida, 62))).toBe(0);
    expect(asuntos().filter((a) => a.includes("no ha salido")).length).toBeGreaterThanOrEqual(4);
    expect(await prisma.notificacion.count({ where: { pedidoId, tipo: "RETRASO" } })).toBe(1);
  });

  it("si falla el correo a la plataforma, el cliente recibe igual su aviso", async () => {
    const admins = (await prisma.usuarioAdmin.findMany({ select: { correo: true } })).map((a) => a.correo);
    vi.mocked(enviarCorreo).mockImplementation(({ para }) => (admins.includes(para) ? Promise.reject(new Error("SMTP caído")) : Promise.resolve()));
    await avisarRutasAtrasadas(masMinutos(salida, 61));
    expect(await prisma.notificacion.count({ where: { pedidoId, tipo: "RETRASO" } })).toBe(1);
  });

  it("una ruta iniciada no se avisa", async () => {
    await prisma.ruta.update({ where: { id: rutaId }, data: { estado: "EN_CURSO" } });
    expect(await avisarRutasAtrasadas(masMinutos(salida, 120))).toBe(0);
  });

  it("pasada la hora la ruta llega marcada como atrasada", async () => {
    const token = relojEn(masMinutos(salida, 61));
    const [ruta] = (await request(app).get("/rutas").set(auth(token))).body as { atrasada: boolean }[];
    expect(ruta.atrasada).toBe(true);
  });

  it("iniciarla al día siguiente recalcula las horas desde ese momento y avisa la hora nueva", async () => {
    const ahora = masMinutos(salida, 24 * 60);
    expect((await iniciarA(ahora)).status).toBe(204);
    const [recogida] = await horas();
    expect(recogida).toBeGreaterThanOrEqual(ahora.getTime());
    expect(asuntos().some((a) => a.includes("Nueva hora"))).toBe(true);
  });

  it("iniciar una ruta a tiempo no cambia sus horas", async () => {
    const antes = await horas();
    expect((await iniciarA(masMinutos(salida, -10))).status).toBe(204);
    expect(await horas()).toEqual(antes);
    expect(asuntos().some((a) => a.includes("Nueva hora"))).toBe(false);
  });

  it("arrancarla con la primera recogida también recalcula la entrega y avisa la hora nueva", async () => {
    const ahora = masMinutos(salida, 24 * 60);
    await recogerA(ahora).expect(204);
    const [, entrega] = await horas();
    expect(entrega).toBeGreaterThan(ahora.getTime());
    expect(asuntos().some((a) => a.startsWith("Nueva hora de entrega"))).toBe(true);
  });

  it("arrancarla a tiempo con la primera recogida no cambia las horas", async () => {
    const antes = await horas();
    await recogerA(salida).expect(204);
    expect(await horas()).toEqual(antes);
    expect(asuntos().some((a) => a.includes("Nueva hora"))).toBe(false);
  });

  it("si la ruta atrasada ya estaba iniciada, la recogida no vuelve a avisar", async () => {
    const ahora = masMinutos(salida, 24 * 60);
    await iniciarA(ahora);
    vi.mocked(enviarCorreo).mockClear();
    await recogerA(masMinutos(ahora, 5)).expect(204);
    expect(asuntos().some((a) => a.includes("Nueva hora"))).toBe(false);
  });

  it("si el recálculo falla, la recogida queda confirmada", async () => {
    vi.spyOn(proveedorHaversine, "matriz").mockRejectedValueOnce(new Error("sin distancias"));
    await recogerA(masMinutos(salida, 24 * 60)).expect(204);
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } })).estado).toBe("EN_TRANSITO");
  });
});
