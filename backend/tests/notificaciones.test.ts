import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { corteDe, parsearFecha } from "../src/lib/fechas.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { cerrarRutasVencidas } from "../src/ruteo/cierre.service.js";
import { usarProveedor } from "../src/ruteo/distancias.js";
import { correoRecordatorio, enviarNotificacionesPendientes } from "../src/notificaciones/notificaciones.service.js";
import { correosDeCreadores } from "../src/core/pedidos/pedidos.consultas.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const F = parsearFecha(fechaEnDias(2));
const diaAntes = new Date(F.getUTCFullYear(), F.getUTCMonth(), F.getUTCDate() - 1, 19);
let cliente: Awaited<ReturnType<typeof crearEmpresa>>;

beforeEach(async () => {
  vi.mocked(enviarCorreo).mockClear();
  cliente = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token, { capacidadPesoKg: 10000 });
  await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "K1", licencia: "L" } });
});
afterEach(() => {
  usarProveedor(null);
  vi.restoreAllMocks();
});

async function pedidoCerrado(): Promise<number> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
  expect(r.status).toBe(201);
  expect(await cerrarRutasVencidas(corteDe(F))).toBe(1);
  return (r.body as { pedido: { id: number } }).pedido.id;
}

describe("enviarNotificacionesPendientes", () => {
  it("un día antes envía un correo por pedido y no lo repite", async () => {
    const id = await pedidoCerrado();
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 1, fallidas: 0 });
    const llamada = vi.mocked(enviarCorreo).mock.calls[0][0];
    expect(llamada.para).toBe((await prisma.usuarioCliente.findFirstOrThrow()).correo);
    expect(llamada.asunto).toBe(`Mañana recogemos tu pedido PED-000${id} · hora estimada 09:00`);
    expect(await prisma.notificacion.count({ where: { pedidoId: id, tipo: "RECORDATORIO_RECOGIDA" } })).toBe(1);
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 0, fallidas: 0 });
  });

  it("dos días antes no envía nada", async () => {
    await pedidoCerrado();
    const dosDias = new Date(diaAntes.getFullYear(), diaAntes.getMonth(), diaAntes.getDate() - 1, 19);
    expect(await enviarNotificacionesPendientes(dosDias)).toEqual({ enviadas: 0, fallidas: 0 });
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("si el SMTP falla cuenta la fallida, no deja registro y se reintenta luego", async () => {
    await pedidoCerrado();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(enviarCorreo).mockRejectedValueOnce(new Error("SMTP down"));
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 0, fallidas: 1 });
    expect((await prisma.ruta.findFirstOrThrow()).estado).toBe("PROGRAMADA");
    expect(await prisma.notificacion.count()).toBe(0);
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 1, fallidas: 0 });
  });

  it("si quien creó el pedido fue desactivado no le llega el recordatorio (ni ningún aviso del pedido)", async () => {
    const id = await pedidoCerrado();
    await prisma.usuarioCliente.updateMany({ data: { estado: "INACTIVO" } });
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 0, fallidas: 0 });
    expect(enviarCorreo).not.toHaveBeenCalled();
    expect((await correosDeCreadores([id])).size).toBe(0);
  });

  it("un pedido sin hora de recogida cuenta como fallida y no deja registro", async () => {
    await pedidoCerrado();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await prisma.paradaRuta.updateMany({ data: { horaEstimada: null } });
    expect(await enviarNotificacionesPendientes(diaAntes)).toEqual({ enviadas: 0, fallidas: 1 });
    expect(enviarCorreo).not.toHaveBeenCalled();
    expect(await prisma.notificacion.count()).toBe(0);
  });
});

describe("correoRecordatorio", () => {
  it("arma asunto y texto con los datos del pedido", () => {
    const pedido = { id: 142, rutaId: 31, emailCreador: "a@b.do", nombreEmpresa: "Acme", origenDireccion: "Calle 1", codigoEntrega: "123456", fechaRecogida: F, destinatario: null };
    const hora = new Date(2026, 10, 18, 7, 55);
    const { asunto, texto } = correoRecordatorio({ pedido, hora, paradas: 4 });
    expect(asunto).toBe("Mañana recogemos tu pedido PED-0142 · hora estimada 07:55");
    for (const linea of [
      "miércoles, 18 de noviembre de 2026",
      "Calle 1",
      "R-0031 · 4 paradas",
      "Código de entrega: 123456",
      "Entrégale este código a quien reciba la mercancía; el conductor lo pedirá al entregar.",
      "La hora es estimada y se calculó al cerrar la ruta.",
    ]) expect(texto).toContain(linea);
  });
});

describe("POST /admin/jobs/ejecutar", () => {
  it("con ahora = corte cierra la ruta y notifica", async () => {
    await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido());
    const r = await request(app).post("/admin/jobs/ejecutar").send({ ahora: corteDe(F).toISOString() });
    expect(r.body).toEqual({ rutasCerradas: 1, rutasAtrasadas: 0, enviadas: 1, fallidas: 0, liquidacionesPagadas: 0 });
  });

  it("rechaza un ahora inválido", async () => {
    expect((await request(app).post("/admin/jobs/ejecutar").send({ ahora: "ayer" })).status).toBe(400);
  });

  it("no existe en producción", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = await request(createApp()).post("/admin/jobs/ejecutar").send({});
    vi.unstubAllEnvs();
    expect(r.status).toBe(404);
  });
});
