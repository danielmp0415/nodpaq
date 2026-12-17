import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { prisma } from "../src/db.js";
import { moneda } from "../src/core/pedidos/factura.pdf.js";
import { reiniciarIntentosDeCodigo } from "../src/core/pedidos/operacion.service.js";
import { rutaImagen } from "../src/lib/archivos.js";
import { codigoEntrega } from "../src/lib/codigoEntrega.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { horaLocal } from "../src/notificaciones/notificaciones.service.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario, espiarEventos, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
// Archivos con la firma real de JPEG/PNG (el backend revisa los bytes iniciales, no solo el prefijo).
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (cuerpo: Buffer) => Buffer.concat([PNG, cuerpo]);
const FOTO = Buffer.concat([JPEG, Buffer.from("jpeg-falso")]);
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};
type Pedido = { id: number; rutaId: number };

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let conductor: string;
beforeEach(async () => {
  vi.mocked(enviarCorreo).mockClear();
  reiniciarIntentosDeCodigo();
  cliente = await crearEmpresa(app);
  const t = await crearTransportista(app);
  await crearCamion(app, t.token);
  conductor = (await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId })).token;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function crear(extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}
async function cerrado(): Promise<Pedido> {
  const p = await crear();
  await cerrarRuta(p.rutaId, new Date());
  return p;
}
const recoger = (id: number, token = conductor, cuerpo?: object) => request(app).post(`/pedidos/${id}/recogida`).set(auth(token)).send(cuerpo);
/** Sin foto, JSON; con foto, multipart como el teléfono (campos de texto + archivo "foto"). */
function entregar(id: number, extra: Record<string, unknown> = {}) {
  const { foto, ...campos }: Record<string, unknown> = { codigo: codigoEntrega(id), recibidoPor: "María Rosario", bultosCompletos: true, ...extra };
  const req = request(app).post(`/pedidos/${id}/entrega`).set(auth(conductor));
  if (!(foto instanceof Buffer)) return req.send(campos);
  for (const [k, v] of Object.entries(campos)) void req.field(k, String(v));
  return req.attach("foto", foto, "foto");
}
const get = (ruta: string, token = cliente.token) => request(app).get(ruta).set(auth(token));
const enDisco = () => readdir(config.uploadsDir).catch(() => []);
const asuntos = () => vi.mocked(enviarCorreo).mock.calls.map((c) => c[0].asunto);
const pad = (id: number) => String(id).padStart(4, "0");

describe("hechaEn: hora real del teléfono (confirmaciones sin conexión)", () => {
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

  it("la recogida y la entrega guardan la hora del teléfono, también en el correo", async () => {
    const { id } = await cerrado();
    const recogidaEn = new Date(Date.now() - 3 * 3600_000);
    const entregaEn = new Date(Date.now() - 2 * 3600_000);
    expect((await recoger(id, conductor, { hechaEn: recogidaEn.toISOString() })).status).toBe(204);
    expect((await entregar(id, { hechaEn: entregaEn.toISOString() })).status).toBe(204);
    const paradas = await prisma.paradaRuta.findMany({ where: { pedidoId: id }, orderBy: { tipo: "desc" } });
    expect(paradas.map((p) => p.horaReal?.getTime())).toEqual([recogidaEn.getTime(), entregaEn.getTime()]);
    expect((await prisma.entrega.findUniqueOrThrow({ where: { pedidoId: id } })).confirmadaEn.getTime()).toBe(entregaEn.getTime());
    const correo = vi.mocked(enviarCorreo).mock.calls.map((c) => c[0]).find((c) => c.asunto.includes("fue entregado"));
    expect(correo?.texto).toContain(`a las ${horaLocal(entregaEn)}`);
  });

  it("fuera de margen (futuro, > 12 h, mal formada o antes de la recogida) → 400 y no cambia nada", async () => {
    const { id } = await cerrado();
    for (const hechaEn of [iso(3 * 60_000), iso(-13 * 3600_000), "ayer"]) {
      expect((await recoger(id, conductor, { hechaEn })).status).toBe(400);
    }
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("PROGRAMADO");
    expect((await recoger(id, conductor, { hechaEn: iso(-60_000) })).status).toBe(204);
    const r = await entregar(id, { hechaEn: iso(-5 * 60_000) });
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: "La hora de la confirmación no es válida" });
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
  });
});

describe("hechaEn: tolerancia de reloj y llegada de la ruta", () => {
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

  it("una entrega hasta 2 min antes de la recogida (relojes desfasados) se acepta y queda a la hora de la recogida", async () => {
    const { id } = await cerrado();
    await recoger(id);
    const recogida = (await prisma.paradaRuta.findUniqueOrThrow({ where: { pedidoId_tipo: { pedidoId: id, tipo: "RECOGIDA" } } })).horaReal!;
    expect((await entregar(id, { hechaEn: new Date(recogida.getTime() - 60_000).toISOString() })).status).toBe(204);
    expect((await prisma.entrega.findUniqueOrThrow({ where: { pedidoId: id } })).confirmadaEn.getTime()).toBe(recogida.getTime());
  });

  it("la llegada real de la ruta es la parada más tardía, no la última que llegó al servidor", async () => {
    const a = await crear();
    const b = await crear();
    expect(b.rutaId).toBe(a.rutaId);
    await cerrarRuta(a.rutaId, new Date());
    await recoger(a.id);
    await recoger(b.id);
    const masTarde = iso(60_000);
    await entregar(a.id, { hechaEn: masTarde }); // encolada con el reloj del teléfono algo adelantado
    await entregar(b.id); // llega después, con la hora del servidor (anterior)
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: a.rutaId } });
    expect(ruta.estado).toBe("COMPLETADA");
    expect(ruta.llegadaReal?.getTime()).toBe(new Date(masTarde).getTime());
  });
});

describe("recogida y entrega", () => {
  it("crear, cerrar, recoger y entregar dejan cada uno su evento con el pedido y la ruta", async () => {
    const eventos = espiarEventos();
    const { id, rutaId } = await cerrado();
    await recoger(id);
    await entregar(id, { foto: FOTO });
    expect(eventos().map((e) => e.evento)).toEqual(["pedido_creado", "ruta_cerrada", "recogida_confirmada", "entrega_confirmada"]);
    expect(eventos()).toEqual([
      expect.objectContaining({ pedido: id, ruta: rutaId, cuenta: expect.any(String) as string }),
      expect.objectContaining({ ruta: rutaId, pedidos: 1, placa: expect.any(String) as string }),
      expect.objectContaining({ pedido: id, cuenta: expect.any(String) as string }),
      expect.objectContaining({ pedido: id, foto: true }),
    ]);
  });

  it("recoger y entregar con foto: ENTREGADO, paradas hechas, ruta COMPLETADA, foto visible y dos correos", async () => {
    const { id, rutaId } = await cerrado();
    expect((await recoger(id)).status).toBe(204);
    expect((await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } })).estado).toBe("EN_CURSO");
    const r = await entregar(id, { nota: "Almacén 2", foto: FOTO });
    expect(r.status).toBe(204);
    const p = await get(`/pedidos/${id}`);
    expect(p.body).toMatchObject({
      estado: "ENTREGADO", recogidoEn: expect.any(String) as string,
      entrega: { en: expect.any(String) as string, recibidoPor: "María Rosario", bultosCompletos: true, nota: "Almacén 2", tieneFoto: true },
    });
    const foto = await get(`/pedidos/${id}/foto-entrega`);
    expect(foto.status).toBe(200);
    expect(foto.headers["content-type"]).toBe("image/jpeg");
    expect(await prisma.fotoEntrega.findMany({ select: { tipo: true } })).toEqual([{ tipo: "CARGA" }]);
    expect(foto.headers["x-content-type-options"]).toBe("nosniff");
    expect(foto.body as Buffer).toEqual(Buffer.concat([JPEG, Buffer.from("jpeg-falso")]));
    const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
    expect(ruta).toMatchObject({ estado: "COMPLETADA", llegadaReal: expect.any(Date) as Date });
    expect(asuntos()).toEqual([`Recogimos tu pedido PED-${pad(id)}`, `Tu pedido PED-${pad(id)} fue entregado`]);
    const [recogida, entrega] = vi.mocked(enviarCorreo).mock.calls.map((c) => c[0]);
    expect(recogida.texto).toContain(`Código de entrega: ${codigoEntrega(id)}`);
    for (const t of ["María Rosario", "Bultos: completos", "Nota: Almacén 2"]) expect(entrega.texto).toContain(t);
    const [archivo] = await enDisco();
    expect(entrega.adjuntos?.[0]).toEqual({ nombre: archivo, ruta: join(config.uploadsDir, archivo) });
    const tipos = (await prisma.notificacion.findMany({ where: { pedidoId: id }, orderBy: { id: "asc" } })).map((n) => n.tipo);
    expect(tipos).toEqual(["RECOGIDA", "ENTREGA", "COBRO_RECHAZADO"]); // la empresa no tiene tarjeta: el cobro al completar falla y queda en la campana
  });

  it("el correo de entrega lleva la factura en PDF con el número y el total que el cliente ve en la app", async () => {
    const { id } = await cerrado();
    await recoger(id);
    expect((await entregar(id)).status).toBe(204);
    const { numero, desglose } = (await get(`/pedidos/${id}/factura`)).body as { numero: string; desglose: { total: number } };
    const correo = vi.mocked(enviarCorreo).mock.calls[1][0];
    const { creadoPor } = await prisma.pedido.findUniqueOrThrow({ where: { id }, select: { creadoPor: { select: { correo: true } } } });
    expect(correo.para).toBe(creadoPor.correo);
    expect(correo.texto).toContain(`Te adjuntamos la factura ${numero} por ${moneda(desglose.total)}.`);
    expect(correo.adjuntos).toEqual([{ nombre: `Factura ${numero} PED-${pad(id)}.pdf`, contenido: expect.any(Buffer) as Buffer }]);
    const [pdf] = correo.adjuntos as { contenido: Buffer }[];
    expect(pdf.contenido.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("si la factura no se puede armar, la entrega queda y el aviso sale sin ella", async () => {
    const { id } = await cerrado();
    await recoger(id);
    await prisma.factura.delete({ where: { pedidoId: id } });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await entregar(id)).status).toBe(204);
    const correo = vi.mocked(enviarCorreo).mock.calls[1][0];
    expect(correo.asunto).toContain("fue entregado");
    expect(correo.texto).not.toContain("factura");
    expect(correo.adjuntos).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(`No se pudo adjuntar la factura del pedido ${id}`));
  });

  it("el conductor sigue viendo la ruta completada, con quién recibió cada entrega", async () => {
    const { id, rutaId } = await cerrado();
    await recoger(id);
    await entregar(id);
    type Parada = { tipo: string; completadaEn: string | null; recibidoPor: string | null };
    const rutas = (await get("/rutas", conductor)).body as { id: number; estadoOperativo: string; costoTotal?: number; paradas: Parada[] }[];
    const ruta = rutas.find((r) => r.id === rutaId)!;
    expect(ruta).toMatchObject({ estadoOperativo: "COMPLETADA" });
    expect(ruta.costoTotal).toBeUndefined();
    expect(ruta.paradas.map((p) => [p.tipo, p.recibidoPor])).toEqual([["RECOGIDA", null], ["ENTREGA", "María Rosario"]]);
  });

  it("entrega sin foto y con bultos incompletos también vale; foto-entrega → 404", async () => {
    const { id } = await cerrado();
    await recoger(id);
    expect((await entregar(id, { bultosCompletos: false })).status).toBe(204);
    expect((await get(`/pedidos/${id}`)).body).toMatchObject({ entrega: { bultosCompletos: false, nota: null, tieneFoto: false } });
    const foto = await get(`/pedidos/${id}/foto-entrega`);
    expect(foto.status).toBe(404);
    expect(foto.body).toEqual({ error: "El pedido no tiene foto de entrega" });
    expect(vi.mocked(enviarCorreo).mock.calls[1][0].texto).toContain("Bultos: incompletos: revisa con el transportista");
  });

  it("ruta ABIERTA → 409; entregar sin haber recogido → 409; recoger dos veces → 409", async () => {
    const abierto = await crear();
    const r = await recoger(abierto.id);
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "La ruta aún no está cerrada" });
    await cerrarRuta(abierto.rutaId, new Date());
    expect((await entregar(abierto.id)).status).toBe(409);
    expect((await recoger(abierto.id)).status).toBe(204);
    const otra = await recoger(abierto.id);
    expect(otra.status).toBe(409);
    expect(otra.body).toEqual({ error: "El pedido ya fue recogido" });
    expect(await prisma.notificacion.count({ where: { tipo: "RECOGIDA" } })).toBe(1);
  });

  it("código incorrecto → 422, sigue EN_TRANSITO y no queda foto en disco", async () => {
    const { id } = await cerrado();
    await recoger(id);
    for (const codigo of ["000000x", codigoEntrega(id) === "123456" ? "654321" : "123456"]) {
      const r = await entregar(id, { codigo, foto: FOTO });
      expect(r.status).toBe(422);
      expect(r.body).toEqual({ error: "Código de entrega incorrecto" });
    }
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
    expect(await enDisco()).toEqual([]);
  });

  it("tras 5 códigos incorrectos el 6.º intento → 429 aunque el código sea correcto; sigue EN_TRANSITO", async () => {
    const { id } = await cerrado();
    await recoger(id);
    for (let i = 0; i < 5; i++) expect((await entregar(id, { codigo: "x" })).status).toBe(422);
    const r = await entregar(id);
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ error: "Demasiados intentos con el código de entrega" });
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
  });

  it("el bloqueo por código incorrecto vence a los 15 minutos", async () => {
    const { id } = await cerrado();
    await recoger(id);
    for (let i = 0; i < 5; i++) await entregar(id, { codigo: "x" });
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 14 * 60_000 });
    expect((await entregar(id)).status).toBe(429);
    vi.setSystemTime(Date.now() + 2 * 60_000);
    expect((await entregar(id)).status).toBe(204);
  });

  it("una entrega correcta limpia los intentos fallidos", async () => {
    const { id } = await cerrado();
    await recoger(id);
    for (let i = 0; i < 4; i++) await entregar(id, { codigo: "x" });
    expect((await entregar(id)).status).toBe(204);
  });

  it("la foto va como archivo: ~1 MB → 204; > 10 MB → 400; JSON de 200 KB (también en la entrega) → 413", async () => {
    const { id } = await cerrado();
    await recoger(id);
    const auth413 = await request(app).post("/auth/login").send({ email: "x".repeat(200 * 1024), password: "y" });
    expect(auth413.status).toBe(413);
    expect(auth413.body).toEqual({ error: "La solicitud es demasiado grande" });
    const jsonGrande = await entregar(id, { nota: "x".repeat(200 * 1024) });
    expect(jsonGrande.status).toBe(413);
    const enorme = await entregar(id, { foto: png(Buffer.alloc(11 * 1024 * 1024)) });
    expect(enorme.status).toBe(400);
    expect(enorme.body).toEqual({ error: "La foto debe ser JPG o PNG de hasta 10 MB" });
    expect(await enDisco()).toEqual([]);
    expect((await entregar(id, { foto: png(Buffer.alloc(1024 * 1024)) })).status).toBe(204);
  });

  it("carácter nulo en el nombre o la nota, con foto → 400 y no se entrega", async () => {
    const { id } = await cerrado();
    await recoger(id);
    for (const extra of [{ recibidoPor: "Ana\0" }, { nota: "ok\0" }]) expect((await entregar(id, { foto: FOTO, ...extra })).status).toBe(400);
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
  });

  it("sin token, la entrega responde 401 antes de leer la foto", async () => {
    const r = await request(app).post("/pedidos/1/entrega").attach("foto", png(Buffer.alloc(1024)), "foto");
    expect(r.status).toBe(401);
  });

  it("fila de foto sin archivo en disco → 404", async () => {
    const { id } = await cerrado();
    await recoger(id);
    await entregar(id, { foto: FOTO });
    for (const archivo of await enDisco()) await rm(join(config.uploadsDir, archivo));
    const r = await get(`/pedidos/${id}/foto-entrega`);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "El pedido no tiene foto de entrega" });
  });

  it("PNG se sirve como image/png; las fotos FIRMA o DANO no cuentan como foto de entrega", async () => {
    const { id } = await cerrado();
    await recoger(id);
    await entregar(id, { foto: png(Buffer.from("png-falso")) });
    expect((await get(`/pedidos/${id}/foto-entrega`)).headers["content-type"]).toBe("image/png");
    await prisma.fotoEntrega.updateMany({ data: { tipo: "FIRMA" } });
    expect((await get(`/pedidos/${id}/foto-entrega`)).status).toBe(404);
    expect((await get(`/pedidos/${id}`)).body).toMatchObject({ entrega: { tieneFoto: false } });
  });

  it("pedido de otro conductor o inexistente → 404; cliente → 403", async () => {
    const { id } = await cerrado();
    const t = await crearTransportista(app);
    const otro = await crearUsuario("CONDUCTOR", { transportistaId: t.transportistaId });
    const r = await recoger(id, otro.token);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "Pedido no encontrado" });
    expect((await recoger(99999)).status).toBe(404);
    expect((await recoger(id, cliente.token)).status).toBe(403);
  });

  it("foto que no es JPG/PNG o > 10 MB → 400; recibidoPor vacío → 400; nada en disco", async () => {
    const { id } = await cerrado();
    await recoger(id);
    const grande = png(Buffer.alloc(10 * 1024 * 1024 + 1 - PNG.length));
    const html = Buffer.from("<html>no soy imagen</html>");
    for (const foto of [Buffer.from("GIF89a"), grande, Buffer.alloc(0), html]) {
      const r = await entregar(id, { foto });
      expect(r.status).toBe(400);
      expect(r.body).toEqual({ error: "La foto debe ser JPG o PNG de hasta 10 MB" });
    }
    expect((await entregar(id, { recibidoPor: "  " })).status).toBe(400);
    expect(await enDisco()).toEqual([]);
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
  });

  it("dos entregas simultáneas → una 204 y otra 409, y queda una sola foto", async () => {
    const { id } = await cerrado();
    await recoger(id);
    const estados = (await Promise.all([entregar(id, { foto: FOTO }), entregar(id, { foto: FOTO })])).map((r) => r.status);
    expect(estados.sort()).toEqual([204, 409]);
    expect(await enDisco()).toHaveLength(1);
    expect(await prisma.entrega.count()).toBe(1);
  });

  it("si el correo falla la operación queda hecha y el log no lleva correos", async () => {
    const { id } = await cerrado();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(enviarCorreo).mockRejectedValueOnce(new Error("SMTP down"));
    expect((await recoger(id)).status).toBe(204);
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain("SMTP down");
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
    expect(await prisma.notificacion.count()).toBe(0);
  });
});

describe("progreso de la ruta", () => {
  it("GET /rutas del conductor muestra EN_CURSO con progreso 2 de 4; el plan del cliente también", async () => {
    const a = await crear();
    const b = await crear(cercano);
    expect(b.rutaId).toBe(a.rutaId);
    await cerrarRuta(a.rutaId, new Date());
    type Ruta = { estadoOperativo: string; progreso: object; paradas: { pedidoId: number; tipo: string; completadaEn: string | null }[] };
    const antes = (await get("/rutas", conductor)).body as Ruta[];
    expect(antes[0]).toMatchObject({ estadoOperativo: "PROGRAMADA", progreso: { hechas: 0, total: 4 } });
    await recoger(a.id);
    await recoger(b.id);
    const [ruta] = (await get("/rutas", conductor)).body as Ruta[];
    expect(ruta).toMatchObject({ estadoOperativo: "EN_CURSO", progreso: { hechas: 2, total: 4 } });
    expect(ruta.paradas.filter((p) => p.completadaEn !== null).map((p) => p.tipo)).toEqual(["RECOGIDA", "RECOGIDA"]);
    const plan = (await get(`/pedidos/${a.id}/ruta`)).body as Ruta;
    expect(plan).toMatchObject({ estado: "EN_CURSO", estadoOperativo: "EN_CURSO", progreso: { hechas: 2, total: 4 } });
    expect(plan.paradas.filter((p) => p.completadaEn !== null)).toHaveLength(2);
    expect(plan.paradas.some((p) => p.pedidoId === b.id)).toBe(false);
  });
});

describe("rutaImagen", () => {
  it("no deja salir de la carpeta de subidas", () => {
    expect(rutaImagen("../../etc/passwd")).toBe(join(config.uploadsDir, "passwd"));
    expect(rutaImagen("/etc/passwd")).toBe(join(config.uploadsDir, "passwd"));
  });
});
