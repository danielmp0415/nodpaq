import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { buscarCamionDisponible, obtenerCamion } from "../src/core/camiones/camiones.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, crearUsuario } from "./helpers.js";

const app = createApp();
const carga = (pesoKg: number) => ({ pesoKg, volumenM3: 1 });
const fecha = new Date(2030, 5, 10, 9);

async function flota() {
  const t = await crearTransportista(app);
  const c1 = await crearCamion(app, t.token, { capacidadPesoKg: 5000, placa: "A-1" });
  const c2 = await crearCamion(app, t.token, { capacidadPesoKg: 10000, placa: "B-2" });
  const conductor = await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: "001", licencia: "L" } });
  return { ...t, c1, c2, conductor };
}

describe("camiones", () => {
  it("admin transportista registra y lista sus camiones", async () => {
    const { token } = await crearTransportista(app);
    const c = { placa: " abc 123 ", capacidadVolumenM3: 30, capacidadPesoKg: 10000, costoPorKm: 5000 };
    const r = await request(app).post("/camiones").set(auth(token)).send(c);
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ placa: "ABC123", capacidadVolumenM3: 30, capacidadPesoKg: 10000, costoPorKm: 5000, modelo: "carga", color: "#FDBC22", vencimientoPoliza: null, estadoPoliza: "SIN_FECHA" });
    expect((await request(app).get("/camiones").set(auth(token))).body).toEqual([r.body]);
  });

  it("guarda ilustración y color; modelo o color inválido → 400", async () => {
    const { token } = await crearTransportista(app);
    const { placa } = await crearCamion(app, token);
    const ok = await request(app).patch(`/camiones/${placa}`).set(auth(token)).send({ modelo: "trailer", color: "#1e6fd9" });
    expect(ok.body).toMatchObject({ modelo: "trailer", color: "#1E6FD9" });
    expect((await request(app).patch(`/camiones/${placa}`).set(auth(token)).send({ modelo: "moto" })).status).toBe(400);
    expect((await request(app).patch(`/camiones/${placa}`).set(auth(token)).send({ color: "red" })).status).toBe(400);
  });

  it("carácter nulo en la placa de la URL → 400", async () => {
    const t = await crearTransportista(app);
    expect((await request(app).patch("/camiones/A%00").set(auth(t.token)).send({ costoPorKm: 5 })).status).toBe(400);
  });

  it("placa duplicada → 409; capacidad ≤ 0 o placa larga → 400; otros roles → 403", async () => {
    const { token, transportistaId } = await crearTransportista(app);
    const { placa } = await crearCamion(app, token);
    const base = { placa, capacidadVolumenM3: 1, capacidadPesoKg: 1, costoPorKm: 1 };
    expect((await request(app).post("/camiones").set(auth(token)).send(base)).status).toBe(409);
    expect((await request(app).post("/camiones").set(auth(token)).send({ ...base, placa: "X", capacidadPesoKg: 0 })).status).toBe(400);
    expect((await request(app).post("/camiones").set(auth(token)).send({ ...base, placa: "12345678901" })).status).toBe(400);
    expect((await request(app).post("/camiones").set(auth(token)).send({ ...base, placa: "X", costoPorKm: 0.004 })).status).toBe(400);
    expect((await request(app).post("/camiones").set(auth(token)).send({ ...base, placa: "X", capacidadPesoKg: 100_000_000 })).status).toBe(400);
    const cond = await crearUsuario("CONDUCTOR", { transportistaId });
    const emp = await crearEmpresa(app);
    expect((await request(app).get("/camiones").set(auth(cond.token))).status).toBe(403);
    expect((await request(app).get("/camiones").set(auth(emp.token))).status).toBe(403);
  });

  it("PATCH /camiones/:placa edita su camión; ajeno o inexistente → 404; placa en el cuerpo → 400", async () => {
    const a = await crearTransportista(app);
    const b = await crearTransportista(app);
    const { placa } = await crearCamion(app, a.token);
    const ok = await request(app).patch(`/camiones/${placa.toLowerCase()}`).set(auth(a.token)).send({ costoPorKm: 7000 });
    expect(ok.body).toMatchObject({ placa, costoPorKm: 7000, capacidadPesoKg: 10000 });
    expect((await request(app).patch(`/camiones/${placa}`).set(auth(b.token)).send({ costoPorKm: 1 })).status).toBe(404);
    expect((await request(app).patch(`/camiones/${placa}`).set(auth(a.token)).send({ placa: "Z" })).status).toBe(400);
  });

  it("PATCH con capacidad menor que la carga de una ruta no completada → 409; si está completada o es suficiente → 200", async () => {
    const f = await flota();
    const data = { origenProvincia: "A", destinoProvincia: "B", fechaSalida: new Date(), llegadaEstimada: new Date(), tarifaKg: 1, tarifaM3: 1, camionPlaca: f.c1.placa, conductorId: f.conductor.id };
    const ruta = await prisma.ruta.create({ data: { ...data, estado: "ABIERTA", pesoOcupadoKg: 3000, volumenOcupadoM3: 10 } });
    const patch = (body: object) => request(app).patch(`/camiones/${f.c1.placa}`).set(auth(f.token)).send(body);
    const otro = await crearTransportista(app);
    expect((await request(app).patch(`/camiones/${f.c1.placa}`).set(auth(otro.token)).send({ capacidadPesoKg: 1 })).status).toBe(404);
    expect((await patch({ capacidadPesoKg: 2000 })).status).toBe(409);
    expect((await patch({ capacidadVolumenM3: 5 })).status).toBe(409);
    expect((await patch({ capacidadPesoKg: 3000, capacidadVolumenM3: 10 })).status).toBe(200);
    await prisma.ruta.update({ where: { id: ruta.id }, data: { estado: "COMPLETADA" } });
    expect((await patch({ capacidadPesoKg: 100 })).status).toBe(200);
  });

  it("PATCH del costo por km con una ruta pendiente → 409 (no recotiza pedidos ya cotizados); mismo costo o ruta completada → 200", async () => {
    const f = await flota();
    const data = { origenProvincia: "A", destinoProvincia: "B", fechaSalida: new Date(), llegadaEstimada: new Date(), tarifaKg: 1, tarifaM3: 1, camionPlaca: f.c1.placa, conductorId: f.conductor.id };
    const ruta = await prisma.ruta.create({ data: { ...data, estado: "ABIERTA" } });
    const patch = (body: object) => request(app).patch(`/camiones/${f.c1.placa}`).set(auth(f.token)).send(body);
    const r = await patch({ costoPorKm: 50000 });
    expect(r.status).toBe(409);
    expect((await obtenerCamion(f.c1.placa)).costoPorKm).toBe(5000);
    // El formulario reenvía el costo sin cambios junto con la capacidad.
    expect((await patch({ costoPorKm: 5000, capacidadPesoKg: 6000 })).status).toBe(200);
    await prisma.ruta.update({ where: { id: ruta.id }, data: { estado: "PROGRAMADA" } });
    expect((await patch({ costoPorKm: 50000 })).status).toBe(409);
    await prisma.ruta.update({ where: { id: ruta.id }, data: { estado: "COMPLETADA" } });
    expect((await patch({ costoPorKm: 50000 })).body).toMatchObject({ costoPorKm: 50000 });
  });

  it("no lista camiones de otro transportista", async () => {
    const a = await crearTransportista(app);
    const b = await crearTransportista(app);
    await crearCamion(app, a.token);
    expect((await request(app).get("/camiones").set(auth(b.token))).body).toEqual([]);
  });
});

describe("buscarCamionDisponible", () => {
  it("elige el más grande que cabe, respeta excluirPlacas y devuelve null si nada cabe", async () => {
    const f = await flota();
    const p = (pesoKg: number, excluirPlacas: string[] = []) => buscarCamionDisponible({ carga: carga(pesoKg), excluirPlacas, fecha });
    expect(await p(3000)).toMatchObject({ camion: { placa: f.c2.placa, costoPorKm: 5000 }, conductorId: f.conductor.id });
    expect((await p(3000, [f.c2.placa]))?.camion.placa).toBe(f.c1.placa);
    expect(await p(12000)).toBeNull();
    expect(await p(3000, [f.c1.placa, f.c2.placa])).toBeNull();
  });

  it("ignora camiones de transportistas PENDIENTE o RECHAZADO", async () => {
    const f = await flota();
    await prisma.transportista.update({ where: { id: f.transportistaId }, data: { estado: "PENDIENTE" } });
    expect(await buscarCamionDisponible({ carga: carga(1), excluirPlacas: [], fecha })).toBeNull();
    await prisma.transportista.update({ where: { id: f.transportistaId }, data: { estado: "RECHAZADO" } });
    expect(await buscarCamionDisponible({ carga: carga(1), excluirPlacas: [], fecha })).toBeNull();
  });

  it("salta camiones sin conductor libre ese día o con ruta ese día", async () => {
    const f = await flota();
    const ruta = { origenProvincia: "A", destinoProvincia: "B", fechaSalida: fecha, llegadaEstimada: fecha, tarifaKg: 1, tarifaM3: 1, estado: "ABIERTA" };
    await prisma.ruta.create({ data: { ...ruta, camionPlaca: f.c2.placa, conductorId: f.conductor.id } });
    const otro = await prisma.conductor.create({ data: { transportistaId: f.transportistaId, nombre: "D", cedula: "002", licencia: "L" } });
    // c2 tiene ruta ese día; c1 queda con el conductor libre
    expect(await buscarCamionDisponible({ carga: carga(1), excluirPlacas: [], fecha })).toMatchObject({ camion: { placa: f.c1.placa }, conductorId: otro.id });
    await prisma.ruta.create({ data: { ...ruta, camionPlaca: f.c1.placa, conductorId: otro.id } });
    expect(await buscarCamionDisponible({ carga: carga(1), excluirPlacas: [], fecha })).toBeNull();
    const otroDia = new Date(2030, 5, 11, 9);
    expect((await buscarCamionDisponible({ carga: carga(1), excluirPlacas: [], fecha: otroDia }))?.camion.placa).toBe(f.c2.placa);
  });

  it("obtenerCamion devuelve el camión o 404", async () => {
    const f = await flota();
    expect(await obtenerCamion(f.c1.placa)).toMatchObject({ placa: "A-1", transportistaId: f.transportistaId });
    await expect(obtenerCamion("NOPE")).rejects.toMatchObject({ status: 404 });
  });
});

describe("GET /conductores", () => {
  it("lista conductores propios con su usuario y su ruta actual", async () => {
    const f = await flota();
    const otra = await crearTransportista(app);
    const { id } = await crearUsuario("CONDUCTOR", { transportistaId: f.transportistaId });
    const conUsuario = (await prisma.usuarioTransportista.findUniqueOrThrow({ where: { id } })).conductorId!;
    const ruta = (dias: number, estado: string, conductorId: number) =>
      prisma.ruta.create({ data: { origenProvincia: "A", destinoProvincia: "B", fechaSalida: new Date(Date.now() + dias * 864e5), llegadaEstimada: new Date(), tarifaKg: 1, tarifaM3: 1, estado, camionPlaca: f.c1.placa, conductorId } });
    await ruta(-5, "COMPLETADA", conUsuario);
    await ruta(3, "COMPLETADA", conUsuario);
    const proxima = await ruta(2, "ABIERTA", conUsuario);
    await ruta(9, "ABIERTA", conUsuario);
    const r = await request(app).get("/conductores").set(auth(f.token));
    const lista = r.body as { id: number; usuario: unknown; rutaActual: unknown }[];
    expect(lista).toHaveLength(2);
    expect(lista.find((c) => c.id === f.conductor.id)).toMatchObject({ usuario: null, rutaActual: null });
    expect(lista.find((c) => c.id === conUsuario)).toMatchObject({
      usuario: { email: expect.stringContaining("@") as string },
      rutaActual: { id: proxima.id, placa: "A-1", estadoOperativo: "EN_CONSOLIDACION" },
    });
    expect((await request(app).get("/conductores").set(auth(otra.token))).body).toEqual([]);
  });
});
