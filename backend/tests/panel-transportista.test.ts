import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { parsearFecha } from "../src/lib/fechas.js";
import { claveMes, ultimos12 } from "../src/lib/meses.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Panel = {
  rutas: number; camiones: number; disponibles: number; proximaSalida: { id: number } | null; rutasActivas: { id: number }[];
  netoMes: number; porCobrar: number; netoEstimado: number; ocupacionMes: number; serie: { mes: string; rutas: number; neto: number; ocupacion: number }[];
};
let empresa: Awaited<ReturnType<typeof crearEmpresa>>;
let t: Awaited<ReturnType<typeof crearTransportista>>;
beforeEach(async () => {
  empresa = await crearEmpresa(app);
  t = await crearTransportista(app);
});

const ver = (token: string, mes = "") => request(app).get(`/panel/transportista${mes && `?mes=${mes}`}`).set(auth(token));
const panel = async (token: string, mes = "") => (await ver(token, mes)).body as Panel;
async function crear(extra: Record<string, unknown> = {}) {
  const r = await request(app).post("/pedidos").set(auth(empresa.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: { id: number; rutaId: number; precioCotizado: number } }).pedido;
}
/** `n` camiones y conductores: cada pedido de más de 5000 kg abre su propia ruta. */
async function flota(n: number) {
  for (let i = 0; i < n; i++) {
    await crearCamion(app, t.token);
    await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
  }
}
const liquidar = (rutaId: number, extra: Record<string, unknown> = {}) =>
  prisma.liquidacion.create({ data: { rutaId, transportistaId: t.transportistaId, montoBruto: 100, comision: 10, montoNeto: 90, estado: "PENDIENTE", ...extra } });

describe("GET /panel/transportista", () => {
  it("sin datos → ceros y nulos, con el aviso de la cuenta bancaria", async () => {
    expect((await ver(t.token)).body).toEqual({
      rutas: 0, programadas: 0, enCurso: 0, proximaSalida: null, camiones: 0, disponibles: 0, rutasActivas: [],
      netoMes: 0, porCobrar: 0, netoEstimado: 0, calificacion: null, calificaciones: 0, ocupacionMes: 0, puntualidad: { entregas: 0, puntualidad: null }, puntualidadPorConductor: [],
      reclamosPorResponder: 0, rutasAtrasadas: 0, conductoresInvitados: 0, camionesFuera: 0, conductoresFuera: 0,
      sinCuentaBancaria: true, transferenciasFallidas: 0, montoFallido: 0,
      seguros: { vencidos: 0, porVencer: 0, sinFecha: 0 }, licencias: { vencidos: 0, porVencer: 0, sinFecha: 0 },
      serie: ultimos12(new Date()).map((mes) => ({ mes, rutas: 0, neto: 0, ocupacion: 0 })),
    });
  });

  it("cuenta sus rutas activas, la próxima salida y el dinero; lo de otro transportista no entra", async () => {
    await flota(3);
    const [abierta, programada, completada] = [await crear({ pesoKg: 6000, fechaRecogida: fechaEnDias(4) }), await crear({ pesoKg: 6000 }), await crear({ pesoKg: 8000 })];
    await prisma.ruta.update({ where: { id: programada.rutaId }, data: { estado: "PROGRAMADA" } });
    const pasado = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 10, 12);
    await prisma.ruta.update({ where: { id: completada.rutaId }, data: { estado: "COMPLETADA", fechaSalida: pasado } });
    await liquidar(completada.rutaId);

    const body = await panel(t.token);
    // Las dos rutas activas son de días distintos y van en el mismo camión: quedan dos libres.
    expect(body).toMatchObject({ rutas: 2, programadas: 1, enCurso: 0, camiones: 3, disponibles: 2, proximaSalida: { id: programada.rutaId }, netoMes: 0, porCobrar: 90, ocupacionMes: 0 });
    expect(body.rutasActivas.map((r) => r.id)).toEqual([programada.rutaId, abierta.rutaId]);
    expect(body.netoEstimado).toBeCloseTo((abierta.precioCotizado + programada.precioCotizado) * 0.9, 1);
    const mes = claveMes(pasado);
    const delPasado = await panel(t.token, mes);
    expect(delPasado).toMatchObject({ netoMes: 90, porCobrar: 90, ocupacionMes: 0.8, rutas: 2 });
    expect(delPasado.serie.find((f) => f.mes === mes)).toEqual({ mes, rutas: 1, neto: 90, ocupacion: 0.8 });

    const ajeno = await panel((await crearTransportista(app)).token, mes);
    expect(ajeno).toMatchObject({ rutas: 0, camiones: 0, netoMes: 0, porCobrar: 0, netoEstimado: 0, ocupacionMes: 0 });
    expect(ajeno.serie.every((f) => f.rutas + f.neto + f.ocupacion === 0)).toBe(true);
  });

  it("avisa de reclamos sin responder, rutas atrasadas, invitados, no disponibles hoy y transferencias fallidas", async () => {
    await flota(2);
    const [atrasada, entregado] = [await crear({ pesoKg: 6000 }), await crear({ pesoKg: 6000 })];
    await prisma.ruta.update({ where: { id: atrasada.rutaId }, data: { estado: "PROGRAMADA", fechaSalida: new Date(Date.now() - 3 * 3_600_000) } });
    await prisma.ruta.update({ where: { id: entregado.rutaId }, data: { estado: "COMPLETADA" } });
    const reclamo = { tipo: "DANO", detalle: "Caja rota", estado: "ABIERTO" };
    await prisma.reclamo.create({ data: { ...reclamo, pedidoId: entregado.id } });
    await prisma.reclamo.create({ data: { ...reclamo, pedidoId: atrasada.id, respuesta: "Ya lo vimos", respondidoEn: new Date() } }); // respondido: no cuenta
    await liquidar(entregado.rutaId, { falloEn: new Date(), motivoFallo: "rechazada" });
    const invitado = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const { conductorId } = await prisma.usuarioTransportista.update({ where: { id: invitado.id }, data: { estado: "INVITADO" } });
    const { placa } = await crearCamion(app, t.token);
    const hoy = parsearFecha(fechaEnDias(0));
    // Dos filas del mismo camión cuentan una vez; la que ya terminó y la futura no cuentan.
    await prisma.indisponibilidad.createMany({ data: [
      { placa, desde: hoy, hasta: null }, { placa, desde: hoy, hasta: hoy }, { conductorId, desde: hoy, hasta: null },
      { conductorId, desde: parsearFecha(fechaEnDias(-5)), hasta: parsearFecha(fechaEnDias(-1)) }, { placa, desde: parsearFecha(fechaEnDias(3)), hasta: null },
    ] });
    const conductor = await prisma.ruta.findUniqueOrThrow({ where: { id: entregado.rutaId } });
    await prisma.calificacion.create({ data: { pedidoId: entregado.id, conductorId: conductor.conductorId, notaConductor: 4, notaServicio: 1 } });
    await prisma.transportista.update({ where: { id: t.transportistaId }, data: { cuentaBancaria: "123456789" } });

    const avisos = { reclamosPorResponder: 1, rutasAtrasadas: 1, conductoresInvitados: 1, camionesFuera: 1, conductoresFuera: 1, transferenciasFallidas: 1, montoFallido: 90 };
    const { camiones, disponibles } = await panel(t.token);
    await prisma.indisponibilidad.deleteMany({ where: { placa } });
    expect(camiones).toBe(3);
    expect((await panel(t.token)).disponibles).toBe(disponibles + 1); // el de fuera de servicio no contaba como disponible
    await prisma.indisponibilidad.create({ data: { placa, desde: hoy, hasta: null } });
    expect(await panel(t.token)).toMatchObject({ ...avisos, sinCuentaBancaria: false, calificacion: 4, calificaciones: 1 });
    expect(await panel((await crearTransportista(app)).token)).toMatchObject({ ...Object.fromEntries(Object.keys(avisos).map((k) => [k, 0])), calificacion: null });
  });

  it("otros roles → 403; ?mes inválido → 400", async () => {
    const conductor = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    for (const token of [empresa.token, conductor.token, ap.token]) expect((await ver(token)).status).toBe(403);
    expect((await ver(t.token, "2999-01")).status).toBe(400);
  });
});
