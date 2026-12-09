import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { luhnValido, marcaDe, vencida } from "../src/pagos/tarjetas.service.js";
import { auth, crearEmpresa, crearTransportista, crearUsuario } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Tarjeta = { id: number; marca: string; ultimos4: string; predeterminada: boolean };
const VISA = { numero: "4242 4242 4242 4242", mes: 12, anio: 2099, cvv: "123", titular: "Ana Pérez" };
const MASTER = { ...VISA, numero: "5555-5555-5555-4444" };

let token: string;
let empresa: Awaited<ReturnType<typeof crearEmpresa>>;
beforeEach(async () => {
  empresa = await crearEmpresa(app);
  token = empresa.token;
});

const registrar = (cuerpo: object, t = token) => request(app).post("/tarjetas").set(auth(t)).send(cuerpo);
const listar = async (t = token) => (await request(app).get("/tarjetas").set(auth(t))).body as Tarjeta[];

describe("validaciones de tarjeta", () => {
  it("marca, Luhn y vencimiento", () => {
    expect([marcaDe("4242"), marcaDe("5555"), marcaDe("2221"), marcaDe("3782"), marcaDe("6011")]).toEqual(["VISA", "MASTERCARD", "MASTERCARD", "AMEX", null]);
    expect(luhnValido("4242424242424242")).toBe(true);
    expect(luhnValido("4242424242424241")).toBe(false);
    expect(luhnValido("79927398713")).toBe(true); // tiene 9 sin duplicar: no vale restar 9 a un 9
    expect(marcaDe("6034")).toBeNull(); // AMEX solo si empieza por 34 o 37
    expect(marcaDe("6555")).toBeNull(); // Mastercard solo si empieza por 51-55 o 22-27
    const hoy = new Date(2026, 10, 15);
    expect([vencida(11, 2026, hoy), vencida(10, 2026, hoy), vencida(1, 2027, hoy), vencida(12, 2025, hoy)]).toEqual([false, true, false, true]);
  });
});

describe("/tarjetas", () => {
  it("la primera queda predeterminada; solo se guardan marca y últimos 4, nunca el número ni el CVV", async () => {
    const r = await registrar(VISA);
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ id: expect.any(Number) as number, marca: "VISA", ultimos4: "4242", mes: 12, anio: 2099, titular: "Ana Pérez", predeterminada: true });
    expect((await registrar(MASTER)).body).toMatchObject({ marca: "MASTERCARD", predeterminada: false });
    const fila = await prisma.tarjeta.findFirstOrThrow({ where: { ultimos4: "4242" } });
    expect(JSON.stringify(fila)).not.toMatch(/4242424242424242|"123"/);
    expect(fila.token).toMatch(/^tok_sim_/);
  });

  it("cambiar la predeterminada deja una sola; al borrar la predeterminada pasa a la más reciente", async () => {
    const visa = (await registrar(VISA)).body as Tarjeta;
    const master = (await registrar(MASTER)).body as Tarjeta;
    const r = await request(app).patch(`/tarjetas/${master.id}/predeterminada`).set(auth(token));
    expect((r.body as Tarjeta[]).map((t) => [t.id, t.predeterminada])).toEqual([[master.id, true], [visa.id, false]]);
    const borrada = await request(app).delete(`/tarjetas/${master.id}`).set(auth(token));
    expect(borrada.body).toEqual([expect.objectContaining({ id: visa.id, predeterminada: true })]);
    await request(app).delete(`/tarjetas/${visa.id}`).set(auth(token)).expect(200, []);
  });

  it("rechaza número inválido, Luhn malo, marca no aceptada, vencida y campos extra", async () => {
    expect((await registrar({ ...VISA, numero: "1234" })).status).toBe(400);
    expect((await registrar({ ...VISA, numero: "4242424242424241" })).body).toEqual({ error: "El número de la tarjeta no es válido" });
    expect((await registrar({ ...VISA, numero: "6011111111111117" })).body).toEqual({ error: "Solo aceptamos Visa, Mastercard o American Express" });
    expect((await registrar({ ...VISA, mes: 1, anio: 2001 })).body).toEqual({ error: "La tarjeta está vencida" });
    expect((await registrar({ ...VISA, cvv: "12" })).status).toBe(400);
    expect((await registrar({ ...VISA, extra: 1 })).status).toBe(400);
    expect(await listar()).toEqual([]);
  });

  it("el operador no ve ni gestiona tarjetas; otra empresa no las toca; el transportista no entra", async () => {
    const t = (await registrar(VISA)).body as Tarjeta;
    const operador = (await crearUsuario("CLIENTE", { clienteId: empresa.clienteId, sucursalId: empresa.sucursalId })).token;
    expect((await request(app).get("/tarjetas").set(auth(operador))).status).toBe(403);
    expect((await registrar(MASTER, operador)).status).toBe(403);
    const otra = (await crearEmpresa(app)).token;
    expect((await request(app).delete(`/tarjetas/${t.id}`).set(auth(otra))).status).toBe(404);
    expect((await request(app).patch(`/tarjetas/${t.id}/predeterminada`).set(auth(otra))).status).toBe(404);
    const transp = (await crearTransportista(app)).token;
    expect((await request(app).get("/tarjetas").set(auth(transp))).status).toBe(403);
  });
});

describe("/tarjetas: formato del número y del CVV", () => {
  it("número y CVV solo con dígitos de principio a fin; mensajes de zod", async () => {
    for (const numero of ["x4242424242424242", "4242424242424242x", "42424242424242424242"]) {
      expect((await registrar({ ...VISA, numero })).body).toMatchObject({ error: "Datos inválidos", detalles: [{ message: "Número de tarjeta inválido" }] });
    }
    for (const cvv of ["x123", "123x", "12345"]) {
      expect((await registrar({ ...VISA, cvv })).body).toMatchObject({ error: "Datos inválidos", detalles: [{ message: "CVV inválido" }] });
    }
    expect(await listar()).toEqual([]);
  });
});

describe("/tarjetas entre empresas y orden", () => {
  const predeterminadas = async (t: string) => (await listar(t)).filter((x) => x.predeterminada).map((x) => x.id);

  it("dos empresas: listar, predeterminar, borrar y registrar la primera no cruzan datos", async () => {
    const visaA = (await registrar(VISA)).body as Tarjeta;
    const masterA = (await registrar(MASTER)).body as Tarjeta;
    const b = (await crearEmpresa(app)).token;
    const visaB = (await registrar(VISA, b)).body as Tarjeta; // la más nueva de la BD
    expect(visaB.predeterminada).toBe(true);
    expect((await listar()).map((t) => t.id)).toEqual([visaA.id, masterA.id]);
    await request(app).patch(`/tarjetas/${masterA.id}/predeterminada`).set(auth(token)).expect(200);
    expect(await predeterminadas(b)).toEqual([visaB.id]);
    await request(app).delete(`/tarjetas/${masterA.id}`).set(auth(token)).expect(200);
    expect(await predeterminadas(token)).toEqual([visaA.id]);
    expect(await predeterminadas(b)).toEqual([visaB.id]);
    expect((await prisma.tarjeta.findUniqueOrThrow({ where: { id: visaB.id } })).predeterminada).toBe(true);
    expect((await request(app).delete("/tarjetas/999999").set(auth(token))).body).toEqual({ error: "Tarjeta no encontrada" });
  });

  it("orden: primero la predeterminada y luego de la más nueva a la más vieja; borrar una no predeterminada no cambia la predeterminada", async () => {
    const visa1 = (await registrar(VISA)).body as Tarjeta;
    const master = (await registrar(MASTER)).body as Tarjeta;
    const visa2 = (await registrar({ ...VISA, numero: "4012888888881881" })).body as Tarjeta;
    expect((await listar()).map((t) => t.id)).toEqual([visa1.id, visa2.id, master.id]);
    await request(app).delete(`/tarjetas/${master.id}`).set(auth(token)).expect(200);
    expect(await predeterminadas(token)).toEqual([visa1.id]);
    const amex = (await registrar({ ...VISA, numero: "378282246310005", cvv: "1234" })).body as Tarjeta;
    await request(app).delete(`/tarjetas/${visa1.id}`).set(auth(token)).expect(200);
    expect(await predeterminadas(token)).toEqual([amex.id]); // pasa a la más reciente que quede, no a la primera
    expect(visa2.predeterminada).toBe(false);
  });
});
