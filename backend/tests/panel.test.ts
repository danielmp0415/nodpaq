import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { aHoraLocal, inicioDeMes, parsearFecha } from "../src/lib/fechas.js";
import { claveMes, ultimos12 } from "../src/lib/meses.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, conTarjeta, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Pedido = { id: number; rutaId: number; precioCotizado: number; precioIndividual: number; ahorro: number };
type Fila = { id: number; nombre: string; usuarios: number; pedidosActivos: number; gastoMes: number; ahorroMes: number; ahorroTotal: number };
type Montos = { gastoMes: number; ahorroMes: number; ahorroTotal: number; individualTotal: number; ocupacionMedia: number };
type SerieEmpresa = { mes: string; pedidos: number; gasto: number; ahorro: number };
type PanelEmpresa = Montos & { serie: SerieEmpresa[]; pedidosPorEstado: { estado: string; n: number }[]; porSucursal?: Fila[]; proximaRecogida: Pedido | null; recientes: Pedido[]; totalPedidos: number; enCamino: { id: number; horaEntregaEstimada: string | null }[] };
type Serie = { mes: string; pedidos: number; rutas: number; comision: number; cobrado: number; ahorro: number; ocupacion: number };
type PanelPlataforma = { serie: Serie[]; pedidosPorEstado: { estado: string; n: number }[]; ultimaIncidencia: { id: number } | null; rutasDeHoy: { id: number }[]; rutasConIncidencia: number[] };

let empresa: Awaited<ReturnType<typeof crearEmpresa>>;
let transportistaId: number;
let atToken: string;
beforeEach(async () => {
  vi.mocked(enviarCorreo).mockClear();
  empresa = await crearEmpresa(app);
  const t = await crearTransportista(app);
  transportistaId = t.transportistaId;
  atToken = t.token;
  await crearCamion(app, t.token);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function crear(token: string, extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}
const get = (ruta: string, token: string) => request(app).get(ruta).set(auth(token));
const panel = async (token: string, mes = "") => (await get(`/panel/empresa${mes && `?mes=${mes}`}`, token)).body as PanelEmpresa;
const conductor = () => crearUsuario("CONDUCTOR", { transportistaId });
const recoger = (id: number, token: string) => request(app).post(`/pedidos/${id}/recogida`).set(auth(token));
const entregar = (id: number, token: string) =>
  request(app).post(`/pedidos/${id}/entrega`).set(auth(token)).send({ codigo: codigoEntrega(id), recibidoPor: "X", bultosCompletos: true });
const ids = (lista: { id: number }[]) => lista.map((p) => p.id);
const round2 = (n: number) => Math.round(n * 100) / 100;

describe("GET /panel/empresa", () => {
  it("CLIENTE ve solo su sucursal; ADMIN_CLIENTE ve la empresa con porSucursal (lo del AC cuenta en la principal)", async () => {
    await conductor();
    const b = await crearSucursal(app, empresa.token, "Santiago");
    const clienteA = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: empresa.sucursalId });
    const clienteB = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    const pedidos = [await crear(clienteA.token), await crear(empresa.token, cercano), await crear(clienteB.token, cercano)];

    const a = await get("/panel/empresa", clienteA.token);
    const e = { body: await panel(empresa.token) };
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ pedidosActivos: 2, asignados: 2, enTransito: 0 });
    expect(a.body).not.toHaveProperty("porSucursal");
    expect([(a.body as PanelEmpresa).totalPedidos, e.body.totalPedidos]).toEqual([2, 3]);
    expect(e.body.porSucursal!.map((s) => [s.id, s.usuarios, s.pedidosActivos])).toEqual([[empresa.sucursalId, 2, 2], [b.id, 1, 1]]);
    // Precio vigente: los primeros pedidos se recotizaron al entrar los siguientes.
    const vigentes = await prisma.pedido.findMany({ where: { id: { in: ids(pedidos) } } });
    const cotizado = vigentes.reduce((s, p) => s + p.precioCotizado!.toNumber(), 0);
    expect(e.body.gastoMes).toBeCloseTo(cotizado, 2);
    expect(e.body.ahorroTotal).toBeCloseTo(e.body.individualTotal - e.body.gastoMes, 2); // todos son de este mes
    expect(e.body.ahorroMes).toBeCloseTo(e.body.ahorroTotal, 2);
  });

  it("gastoMes y ahorroMes ignoran pedidos de meses anteriores", async () => {
    await conductor();
    const viejo = await crear(empresa.token);
    const nuevo = await crear(empresa.token, { fechaRecogida: fechaEnDias(3) });
    // creadoEn lo pone la BD: se fija relativo a `desde` y el servicio ve el mismo "ahora" (sin cruzar la medianoche del día 1).
    const ahora = new Date();
    const desde = inicioDeMes(ahora);
    await prisma.pedido.update({ where: { id: viejo.id }, data: { creadoEn: new Date(desde.getTime() - 1) } });
    await prisma.pedido.update({ where: { id: nuevo.id }, data: { creadoEn: desde } });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(ahora);

    const body = await panel(empresa.token);
    expect(body.gastoMes).toBe(nuevo.precioCotizado);
    expect(body.ahorroMes).toBe(nuevo.ahorro);
    expect(body.individualTotal).toBe(round2(viejo.precioIndividual + nuevo.precioIndividual));
    expect(body.ahorroTotal).toBe(round2(viejo.ahorro + nuevo.ahorro));
    expect(body.porSucursal![0]).toMatchObject({ pedidosActivos: 2, gastoMes: nuevo.precioCotizado });
  });

  it("?mes= trae gasto y sucursal del mes; la serie y la dona respetan el alcance y los cancelados", async () => {
    await conductor();
    const b = await crearSucursal(app, empresa.token, "Santiago");
    const otra = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    const [viejo, cancelado, vivo] = [await crear(empresa.token), await crear(empresa.token, { fechaRecogida: fechaEnDias(3) }), await crear(empresa.token, { fechaRecogida: fechaEnDias(4) })];
    const pasado = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 10, 12);
    for (const p of [viejo, cancelado]) await prisma.pedido.update({ where: { id: p.id }, data: { creadoEn: pasado } });
    await prisma.pedido.update({ where: { id: cancelado.id }, data: { estado: "CANCELADO" } });
    const mes = claveMes(pasado);

    const delPasado = await panel(empresa.token, mes);
    expect(delPasado.gastoMes).toBe(viejo.precioCotizado);
    expect(delPasado.porSucursal![0]).toMatchObject({ gastoMes: viejo.precioCotizado, ahorroMes: viejo.ahorro });
    expect(delPasado.pedidosPorEstado).toContainEqual({ estado: "CANCELADO", n: 1 });
    expect(delPasado.pedidosPorEstado.reduce((s, e) => s + e.n, 0)).toBe(2);
    expect(delPasado.serie.find((f) => f.mes === mes)).toEqual({ mes, pedidos: 2, gasto: viejo.precioCotizado, ahorro: viejo.ahorro });
    const actual = await panel(empresa.token);
    expect(actual).toMatchObject({ gastoMes: vivo.precioCotizado });
    expect(actual.pedidosPorEstado.reduce((s, e) => s + e.n, 0)).toBe(1);
    const ajeno = await panel(otra.token, mes);
    expect(ajeno.serie.every((f) => f.pedidos === 0)).toBe(true);
    expect(ajeno.pedidosPorEstado).toEqual([]);
  });

  it("RF-02.5: cada sucursal trae su ahorro acumulado de todos los meses, sin cancelados; las filas suman el de la empresa", async () => {
    await conductor();
    const b = await crearSucursal(app, empresa.token, "Santiago");
    const otra = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    const [viejo, cancelado] = [await crear(empresa.token), await crear(empresa.token, { fechaRecogida: fechaEnDias(3) })];
    await crear(otra.token, { ...cercano, fechaRecogida: fechaEnDias(4) });
    const pasado = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 10, 12);
    await prisma.pedido.update({ where: { id: viejo.id }, data: { creadoEn: pasado } });
    await prisma.pedido.update({ where: { id: cancelado.id }, data: { estado: "CANCELADO" } });

    const vigentes = await prisma.pedido.findMany({ where: { estado: { not: "CANCELADO" } }, include: { creadoPor: true } });
    const ahorroDe = (sucursalId: number) => round2(vigentes.filter((p) => p.creadoPor.sucursalId === sucursalId)
      .reduce((t, p) => t + p.precioIndividual!.toNumber() - p.precioCotizado!.toNumber(), 0));
    const body = await panel(empresa.token);
    expect(body.porSucursal!.map((f) => [f.id, f.ahorroTotal])).toEqual([[empresa.sucursalId, ahorroDe(empresa.sucursalId)], [b.id, ahorroDe(b.id)]]);
    expect(round2(body.porSucursal!.reduce((t, f) => t + f.ahorroTotal, 0))).toBeCloseTo(body.ahorroTotal, 2);
    expect((await panel(empresa.token, claveMes(pasado))).porSucursal!.map((f) => f.ahorroTotal)).toEqual(body.porSucursal!.map((f) => f.ahorroTotal));
  });

  it("?mes inválido o futuro → 400", async () => {
    for (const mes of ["hola", "2026-13", "2999-01"]) expect((await get(`/panel/empresa?mes=${mes}`, empresa.token)).status).toBe(400);
  });

  it("un cancelado no cuenta como activo ni suma gasto o ahorro, pero sale en recientes", async () => {
    await conductor();
    const vivo = await crear(empresa.token);
    const cancelado = await crear(empresa.token, { fechaRecogida: fechaEnDias(3) });
    await prisma.pedido.update({ where: { id: cancelado.id }, data: { estado: "CANCELADO" } });
    const body = await panel(empresa.token);
    expect(body).toMatchObject({ pedidosActivos: 1, totalPedidos: 1, gastoMes: vivo.precioCotizado, ahorroMes: vivo.ahorro, individualTotal: vivo.precioIndividual });
    expect(body.porSucursal![0]).toMatchObject({ pedidosActivos: 1, gastoMes: vivo.precioCotizado });
    expect(body.recientes.map((p) => p.id)).toEqual([cancelado.id, vivo.id]);
  });

  it("sin pedidos → todo 0, ocupación 0 y la sucursal sale igual en porSucursal", async () => {
    const vacia = await crearSucursal(app, empresa.token, "Vacía");
    const body = await panel(empresa.token);
    expect(body).toEqual({
      pedidosActivos: 0, totalPedidos: 0, asignados: 0, enTransito: 0, proximaRecogida: null, gastoMes: 0, ahorroMes: 0, ahorroTotal: 0, individualTotal: 0,
      ocupacionMedia: 0, puntualidad: { entregas: 0, puntualidad: null }, enCamino: [], recientes: [], pedidosPorEstado: [],
      enDevolucion: { n: 0, pedidoId: null }, conReclamo: { n: 0, pedidoId: null }, sinCalificar: { n: 0, pedidoId: null },
      cobrosRechazados: 0, montoRechazado: 0, sinTarjeta: true, usuariosInvitados: 0,
      serie: ultimos12(new Date()).map((mes) => ({ mes, pedidos: 0, gasto: 0, ahorro: 0 })),
      porSucursal: [
        { id: empresa.sucursalId, nombre: "Principal", direccion: "Av. 27 de Febrero 1", usuarios: 1, pedidosActivos: 0, gastoMes: 0, ahorroMes: 0, ahorroTotal: 0 },
        { id: vacia.id, nombre: "Vacía", direccion: "Calle 2", usuarios: 0, pedidosActivos: 0, gastoMes: 0, ahorroMes: 0, ahorroTotal: 0 },
      ],
    });
  });

  it("asignados/enTransito tras una recogida, próxima recogida, 4 recientes y ocupación media", async () => {
    const co = await conductor();
    const delDia = [await crear(empresa.token), await crear(empresa.token, cercano), await crear(empresa.token, cercano), await crear(empresa.token)];
    const otroDia = await crear(empresa.token, { fechaRecogida: fechaEnDias(3) });
    await cerrarRuta(delDia[0].rutaId, new Date());
    expect((await recoger(delDia[0].id, co.token)).status).toBe(204);

    const body = await panel(empresa.token);
    expect(body).toMatchObject({ pedidosActivos: 5, asignados: 4, enTransito: 1 });
    expect(body.proximaRecogida).toMatchObject({ id: delDia[1].id, estado: "PROGRAMADO", codigoEntrega: codigoEntrega(delDia[1].id) });
    expect(ids(body.recientes)).toEqual([otroDia.id, delDia[3].id, delDia[2].id, delDia[1].id]);
    // Ruta del día: 4000 kg de 10000 (0.4) vs 8 m³ de 30; la otra: 1000 kg (0.1) vs 2 m³ → (0.4 + 0.1) / 2.
    expect(body.ocupacionMedia).toBe(0.25);
  });

  it("avisa de devoluciones, reclamos, pedidos sin calificar, cobros, tarjeta e invitaciones; el CL solo lo de su sucursal", async () => {
    const co = await conductor();
    const b = await crearSucursal(app, empresa.token, "Santiago");
    const cl = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    const [devuelta, reclamado, calificado, deSucursal] = [await crear(empresa.token), await crear(empresa.token), await crear(empresa.token), await crear(cl.token)];
    const estado = (id: number, valor: string) => prisma.pedido.update({ where: { id }, data: { estado: valor } });
    await estado(devuelta.id, "EN_DEVOLUCION");
    for (const p of [reclamado, calificado, deSucursal]) await estado(p.id, "ENTREGADO");
    await prisma.reclamo.create({ data: { pedidoId: reclamado.id, tipo: "DANO", detalle: "Rota", estado: "ABIERTO" } });
    await prisma.reclamo.create({ data: { pedidoId: calificado.id, tipo: "DANO", detalle: "Rota", estado: "RESUELTO" } });
    const { conductorId } = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: co.id } });
    await prisma.calificacion.create({ data: { pedidoId: calificado.id, conductorId: conductorId!, notaConductor: 5, notaServicio: 5 } });
    await prisma.factura.create({ data: { pedidoId: reclamado.id, subtotal: 100, itbis: 18, total: 118, estado: "PENDIENTE_PAGO" } });
    await prisma.factura.create({ data: { pedidoId: calificado.id, subtotal: 100, itbis: 18, total: 118, estado: "EMITIDA" } });
    const invitado = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    await prisma.usuarioCliente.update({ where: { id: invitado.id }, data: { estado: "INVITADO" } });
    await conTarjeta(empresa.clienteId);

    expect(await panel(empresa.token)).toMatchObject({
      enDevolucion: { n: 1, pedidoId: devuelta.id }, conReclamo: { n: 1, pedidoId: reclamado.id }, sinCalificar: { n: 2, pedidoId: reclamado.id },
      cobrosRechazados: 1, montoRechazado: 118, sinTarjeta: false, usuariosInvitados: 1,
    });
    const delCliente = await panel(cl.token);
    expect(delCliente).toMatchObject({ enDevolucion: { n: 0, pedidoId: null }, conReclamo: { n: 0 }, sinCalificar: { n: 1, pedidoId: deSucursal.id } });
    for (const campo of ["cobrosRechazados", "montoRechazado", "sinTarjeta", "usuariosInvitados"]) expect(delCliente).not.toHaveProperty(campo);
  });

  it("en camino: los pedidos en tránsito que ve, el que llega antes primero y los sin hora al final", async () => {
    await conductor();
    const b = await crearSucursal(app, empresa.token, "Santiago");
    const cl = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: b.id });
    const [tarde, pronto, sinHora, quieto] = [await crear(empresa.token), await crear(empresa.token), await crear(cl.token), await crear(empresa.token)];
    for (const p of [tarde, pronto, sinHora]) await prisma.pedido.update({ where: { id: p.id }, data: { estado: "EN_TRANSITO" } });
    const llega = (p: Pedido, horaEstimada: Date | null) => prisma.paradaRuta.update({ where: { pedidoId_tipo: { pedidoId: p.id, tipo: "ENTREGA" } }, data: { horaEstimada } });
    const hora = new Date(Date.now() + 3_600_000);
    await llega(tarde, new Date(hora.getTime() + 3_600_000));
    await llega(pronto, hora);
    await llega(sinHora, null);
    const { enCamino } = await panel(empresa.token);
    expect(enCamino.map((p) => p.id)).toEqual([pronto.id, tarde.id, sinHora.id]);
    expect(enCamino.map((p) => p.id)).not.toContain(quieto.id);
    expect(enCamino[0].horaEntregaEstimada).toBe(hora.toISOString());
    expect((await panel(cl.token)).enCamino.map((p) => [p.id, p.horaEntregaEstimada])).toEqual([[sinHora.id, null]]);
  });

  it("la próxima recogida ignora fechas pasadas", async () => {
    await conductor();
    const p = await crear(empresa.token);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(aHoraLocal(parsearFecha(fechaEnDias(3)), 9));
    // El token se firma con el reloj falso para que no salga vencido.
    const ac = await crearUsuario("ADMIN_CLIENTE", { clienteId: empresa.clienteId, sucursalId: empresa.sucursalId });
    const body = await panel(ac.token);
    expect(body.proximaRecogida).toBeNull();
    expect(ids(body.recientes)).toEqual([p.id]);
  });

  it("otros roles → 403", async () => {
    const co = await conductor();
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    for (const token of [co.token, atToken, ap.token]) expect((await get("/panel/empresa", token)).status).toBe(403);
  });
});

describe("GET /panel/plataforma", () => {
  it("cuenta pedidos, rutas de hoy, pendientes con el más antiguo, incidencias abiertas con la última y el ahorro", async () => {
    await crearCamion(app, atToken);
    const [c1, c2] = [await conductor(), await conductor()];
    const tokenDe = new Map<number, string>();
    for (const c of [c1, c2]) tokenDe.set((await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id: c.id } })).conductorId!, c.token);
    const p1 = await crear(empresa.token, { pesoKg: 6000 });
    const p3 = await crear(empresa.token, { ...cercano, pesoKg: 1000 });
    const p2 = await crear(empresa.token, { pesoKg: 6000 });
    expect(p3.rutaId).toBe(p1.rutaId);
    expect(p2.rutaId).not.toBe(p1.rutaId);
    for (const r of [p1.rutaId, p2.rutaId]) await cerrarRuta(r, new Date());
    const ruta1 = await prisma.ruta.findUniqueOrThrow({ where: { id: p1.rutaId } });
    const co1 = tokenDe.get(ruta1.conductorId)!;
    const co2 = tokenDe.get((await prisma.ruta.findUniqueOrThrow({ where: { id: p2.rutaId } })).conductorId)!;
    for (const id of [p1.id, p3.id]) expect((await recoger(id, co1)).status).toBe(204);
    expect((await entregar(p3.id, co1)).status).toBe(204);

    const pendientes = [await crearTransportista(app, { aprobado: false }), await crearTransportista(app, { aprobado: false })];
    const antiguo = new Date(2026, 0, 5, 10);
    await prisma.transportista.update({ where: { id: pendientes[1].transportistaId }, data: { creadoEn: antiguo } });

    const reportar = (pedidoId: number, token: string) => request(app).post("/incidencias").set(auth(token))
      .send({ pedidoId, tipoId: 1, detalle: "Algo pasó", requiereReasignacion: false });
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    const i1 = (await reportar(p1.id, co1)).body as { id: number };
    const i2 = (await reportar(p2.id, co2)).body as { id: number };
    const i3 = (await reportar(p2.id, co2)).body as { id: number };
    expect((await request(app).patch(`/incidencias/${i3.id}`).set(auth(ap.token)).send({ resuelta: true })).status).toBe(200);

    // Una liquidación pendiente sin cuenta bancaria (la cuenta) y una pagada (no cuenta).
    await prisma.transportista.update({ where: { id: transportistaId }, data: { cuentaBancaria: null } });
    const liquidacion = { transportistaId, montoBruto: 100, comision: 10, montoNeto: 90 };
    await prisma.liquidacion.create({ data: { ...liquidacion, rutaId: p1.rutaId, estado: "PENDIENTE" } });
    await prisma.liquidacion.create({ data: { ...liquidacion, rutaId: p2.rutaId, estado: "PAGADA", falloEn: new Date() } }); // pagada: su fallo ya no cuenta
    await prisma.liquidacion.updateMany({ where: { rutaId: p1.rutaId }, data: { falloEn: new Date(), motivoFallo: "rechazada" } });
    // Las facturas de cerrar las rutas quedan EMITIDA (por cobrar); una rechazada, y una pagada que no cuenta.
    const facturas = await prisma.factura.findMany({ orderBy: { id: "asc" } });
    await prisma.factura.update({ where: { id: facturas[0].id }, data: { estado: "PENDIENTE_PAGO" } });
    await prisma.factura.update({ where: { id: facturas[1].id }, data: { estado: "PAGADA" } });
    const porCobrar = round2(facturas.filter((_, i) => i !== 1).reduce((s, f) => s + f.total.toNumber(), 0));
    // Cobrado del mes: solo pagos aprobados desde el día 1 (el rechazado y el del mes pasado no cuentan).
    const pago = { monto: 500, metodo: "visa •••• 4242", referencia: "x" };
    await prisma.pago.createMany({ data: [
      { ...pago, facturaId: facturas[1].id, estado: "APROBADO", fecha: aHoraLocal(parsearFecha(fechaEnDias(2)), 5) }, // mismo día que el reloj falso
      { ...pago, facturaId: facturas[0].id, estado: "RECHAZADO" },
      { ...pago, facturaId: facturas[2].id, estado: "APROBADO", fecha: new Date(2020, 0, 15) },
    ] });

    // Errores del navegador: cuentan los de las últimas 24 h (respecto del reloj falso de abajo).
    const reloj = aHoraLocal(parsearFecha(fechaEnDias(2)), 6);
    await prisma.errorNavegador.createMany({ data: [
      { tipo: "error", mensaje: "viejo", ruta: "/a", fecha: new Date(reloj.getTime() - 25 * 3_600_000) },
      { tipo: "render", mensaje: "reciente", ruta: "/empresa", fecha: new Date(reloj.getTime() - 3_600_000) },
    ] });

    const mesCreacion = claveMes(new Date()); // los pedidos se crearon con el reloj real
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(reloj);
    const r = await get("/panel/plataforma", (await crearUsuario("ADMIN_PLATAFORMA")).token); // firmado con el reloj falso
    expect(r.status).toBe(200);
    const body = r.body as PanelPlataforma;
    const precios = await prisma.pedido.findMany({ select: { precioCotizado: true, precioIndividual: true } });
    const ahorro = precios.reduce((s, p) => s + p.precioIndividual!.toNumber() - p.precioCotizado!.toNumber(), 0);
    expect(body).toMatchObject({
      pedidosActivos: 2, enRuta: 1, rutasHoy: 2, enCursoHoy: 1, programadasHoy: 1,
      ocupacionMes: 0.7, // 7000 de 10000 kg; la otra ruta está programada y no cuenta
      transportistasPendientes: 2, pendienteMasAntiguo: antiguo.toISOString(),
      incidenciasAbiertas: 2, ahorroTotal: round2(ahorro), liquidacionesSinCuenta: 1, montoSinCuenta: 90, transferenciasFallidas: 1, montoFallido: 90,
      erroresNavegador: 1, ultimoErrorNavegador: { ruta: "/empresa" },
      comisionMes: 20, porPagarTransportistas: 90, porCobrar, cobrosRechazados: 1, montoRechazado: facturas[0].total.toNumber(),
      cobradoMes: 500, cobrosMes: 1,
    });
    expect(body.rutasConIncidencia.sort()).toEqual([p1.rutaId, p2.rutaId].sort());
    expect(body.ultimaIncidencia).toMatchObject({ id: i2.id, estado: "ABIERTA", pedidoId: p2.id });
    expect(i1.id).toBeLessThan(i2.id);
    expect(ids(body.rutasDeHoy).sort()).toEqual([p1.rutaId, p2.rutaId].sort());
    // La serie y la dona cuentan lo mismo (el reloj falso puede caer en otro mes: se busca por clave).
    expect(body.serie.find((f) => f.mes === mesCreacion)?.pedidos).toBe(3);
    expect(body.serie.reduce((s, f) => s + f.rutas, 0)).toBe(2);
    const dona = (await get(`/panel/plataforma?mes=${mesCreacion}`, (await crearUsuario("ADMIN_PLATAFORMA")).token)).body as PanelPlataforma;
    expect(dona.pedidosPorEstado.reduce((s, e) => s + e.n, 0)).toBe(3);
  });

  it("?mes= mueve las cifras del mes y no las del momento", async () => {
    const ahora = new Date();
    const delMes = (delta: number) => new Date(ahora.getFullYear(), ahora.getMonth() + delta, 10, 12);
    await crearCamion(app, atToken);
    await conductor();
    await conductor();
    const [a, b] = [await crear(empresa.token, { pesoKg: 6000 }), await crear(empresa.token, { pesoKg: 6000 })];
    expect(a.rutaId).not.toBe(b.rutaId);
    await cerrarRuta(a.rutaId, new Date());
    await prisma.ruta.update({ where: { id: a.rutaId }, data: { fechaSalida: delMes(-1) } });
    await prisma.ruta.update({ where: { id: b.rutaId }, data: { fechaSalida: delMes(1) } });
    const liquidacion = { transportistaId, montoBruto: 100, montoNeto: 90, estado: "PENDIENTE" };
    await prisma.liquidacion.create({ data: { ...liquidacion, comision: 10, rutaId: a.rutaId } });
    await prisma.liquidacion.create({ data: { ...liquidacion, comision: 7, rutaId: b.rutaId } });
    const factura = await prisma.factura.findFirstOrThrow();
    await prisma.pago.create({ data: { facturaId: factura.id, monto: 300, metodo: "visa", estado: "APROBADO", fecha: delMes(-1) } });
    const token = (await crearUsuario("ADMIN_PLATAFORMA")).token;
    const pasado = (await get(`/panel/plataforma?mes=${claveMes(delMes(-1))}`, token)).body as Record<string, number>;
    const actual = (await get("/panel/plataforma", token)).body as Record<string, number>;
    expect(pasado).toMatchObject({ comisionMes: 10, cobradoMes: 300, cobrosMes: 1 });
    expect(actual).toMatchObject({ comisionMes: 0, cobradoMes: 0, cobrosMes: 0 });
    expect(actual.pedidosActivos).toBe(pasado.pedidosActivos);
  });

  it("ocupación y ahorro son del mes elegido: solo rutas que ya salieron y pedidos sin cancelar", async () => {
    const ahora = new Date();
    const pasado = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 10, 12);
    for (let i = 0; i < 3; i++) await crearCamion(app, atToken);
    for (let i = 0; i < 4; i++) await conductor();
    const [enCurso, completada, cancelada, abierta] = [await crear(empresa.token, { pesoKg: 6000 }), await crear(empresa.token, { pesoKg: 8000 }), await crear(empresa.token, { pesoKg: 7000 }), await crear(empresa.token, { pesoKg: 9000 })];
    expect(new Set([enCurso, completada, cancelada, abierta].map((p) => p.rutaId)).size).toBe(4);
    const poner = (p: Pedido, estado: string) => prisma.ruta.update({ where: { id: p.rutaId }, data: { estado, fechaSalida: pasado } });
    await poner(enCurso, "EN_CURSO");
    await poner(completada, "COMPLETADA");
    await poner(cancelada, "CANCELADA");
    await poner(abierta, "ABIERTA");
    await prisma.pedido.update({ where: { id: cancelada.id }, data: { estado: "CANCELADO", creadoEn: pasado } });
    await prisma.pedido.update({ where: { id: completada.id }, data: { creadoEn: pasado, precioCotizado: 100, precioIndividual: 250 } });

    const token = (await crearUsuario("ADMIN_PLATAFORMA")).token;
    const body = (await get(`/panel/plataforma?mes=${claveMes(pasado)}`, token)).body as PanelPlataforma;
    expect(body).toMatchObject({ ocupacionMes: 0.7, ahorroMes: 150 }); // (0.6 + 0.8) / 2
    expect(body.serie.find((f) => f.mes === claveMes(pasado))).toMatchObject({ ocupacion: 0.7, ahorro: 150 });
    expect((await get("/panel/plataforma", token)).body).toMatchObject({ ocupacionMes: 0 });
  });

  it("avisa de las rutas de mañana con menos del 40 % de ocupación", async () => {
    for (let i = 0; i < 4; i++) { await crearCamion(app, atToken); await conductor(); }
    const pedidos = [await crear(empresa.token, { pesoKg: 5100 }), await crear(empresa.token, { pesoKg: 5200 }), await crear(empresa.token, { pesoKg: 5300 }), await crear(empresa.token, { pesoKg: 5400 })];
    expect(new Set(pedidos.map((p) => p.rutaId)).size).toBe(4);
    const manana = aHoraLocal(parsearFecha(fechaEnDias(1)), 9);
    const poner = (p: Pedido, pesoOcupadoKg: number, extra: { estado?: string; fechaSalida?: Date } = {}) =>
      prisma.ruta.update({ where: { id: p.rutaId }, data: { pesoOcupadoKg, fechaSalida: manana, ...extra } });
    await poner(pedidos[0], 3900);
    await poner(pedidos[1], 4000); // justo 40 %: no avisa
    await poner(pedidos[2], 1000, { estado: "CANCELADA" });
    await poner(pedidos[3], 1000, { fechaSalida: aHoraLocal(parsearFecha(fechaEnDias(2)), 9) });
    expect((await get("/panel/plataforma", (await crearUsuario("ADMIN_PLATAFORMA")).token)).body).toMatchObject({ rutasPocoOcupadas: 1 });
  });

  it("la serie tiene 12 meses con ceros", async () => {
    const body = (await get("/panel/plataforma", (await crearUsuario("ADMIN_PLATAFORMA")).token)).body as PanelPlataforma;
    expect(body.serie).toHaveLength(12);
    expect(body.serie[11].mes).toBe(claveMes(new Date()));
    expect(body.serie.every((f) => f.pedidos + f.rutas + f.comision + f.cobrado + f.ahorro + f.ocupacion === 0)).toBe(true);
    expect(body.pedidosPorEstado).toEqual([]);
  });

  it("?mes inválido o futuro → 400", async () => {
    const token = (await crearUsuario("ADMIN_PLATAFORMA")).token;
    for (const mes of ["2026-13", "2999-01"]) expect((await get(`/panel/plataforma?mes=${mes}`, token)).status).toBe(400);
  });

  it("sin datos → ceros y nulos", async () => {
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await get("/panel/plataforma", ap.token)).body).toEqual({
      pedidosActivos: 0, enRuta: 0, rutasHoy: 0, enCursoHoy: 0, programadasHoy: 0, atrasadasHoy: 0, ocupacionMes: 0, ahorroMes: 0, transportistasPendientes: 0,
      pendienteMasAntiguo: null, reclamosAbiertos: 0, incidenciasAbiertas: 0, ultimaIncidencia: null, ahorroTotal: 0, rutasDeHoy: [],
      liquidacionesSinCuenta: 0, montoSinCuenta: 0, transferenciasFallidas: 0, montoFallido: 0, rutasConIncidencia: [],
      comisionMes: 0, porPagarTransportistas: 0, porCobrar: 0, cobrosRechazados: 0, montoRechazado: 0, cobradoMes: 0, cobrosMes: 0,
      erroresNavegador: 0, ultimoErrorNavegador: null, pedidosPorEstado: [],
      puntualidad: { entregas: 0, puntualidad: null }, ranking: [], rutasPocoOcupadas: 0,
      serie: ultimos12(new Date()).map((mes) => ({ mes, pedidos: 0, ahorro: 0, rutas: 0, comision: 0, cobrado: 0, ocupacion: 0 })),
    });
  });

  it("CLIENTE y ADMIN_CLIENTE → 403", async () => {
    const cliente = await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: empresa.sucursalId });
    for (const token of [cliente.token, empresa.token]) expect((await get("/panel/plataforma", token)).status).toBe(403);
  });
});
