import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { auth, crearEmpresa, crearSucursal, crearUsuario } from "./helpers.js";

const app = createApp();
const lista = async (token: string) => (await request(app).get("/sucursales").set(auth(token))).body as { id: number; nombre: string; usuarios: number; pedidosMes: number; esPrincipal: boolean }[];

describe("sucursales", () => {
  it("ADMIN_CLIENTE crea y edita sucursales; nombre repetido → 409", async () => {
    const { token } = await crearEmpresa(app);
    const { id } = await crearSucursal(app, token, "Norte");
    expect((await request(app).post("/sucursales").set(auth(token)).send({ nombre: "norte", provincia: "X", direccion: "Y" })).status).toBe(409);
    const ok = await request(app).patch(`/sucursales/${id}`).set(auth(token)).send({ direccion: "Nueva 5", lat: 18.5, lng: -69.9 });
    expect(ok.body).toMatchObject({ nombre: "Norte", direccion: "Nueva 5", lat: 18.5, esPrincipal: false, estado: "ACTIVA" });
    expect((await request(app).patch(`/sucursales/${id}`).set(auth(token)).send({ nombre: "Principal" })).status).toBe(409);
    expect((await request(app).patch(`/sucursales/${id}`).set(auth(token)).send({ nombre: "Norte" })).status).toBe(200);
    expect((await lista(token)).map((s) => s.nombre)).toEqual(["Principal", "Norte"]);
  });

  it("\\, % y _ en el nombre son texto y no comodines; un carácter nulo → 400", async () => {
    const { token } = await crearEmpresa(app);
    const crear = async (nombre: string) => (await request(app).post("/sucursales").set(auth(token)).send({ nombre, provincia: "X", direccion: "Y" })).status;
    for (const nombre of ["Norte\\", "%", "Princi_al"]) {
      expect(await crear(nombre)).toBe(201);
      expect(await crear(nombre)).toBe(409);
    }
    expect(await crear("Sur\0")).toBe(400);
  });

  it("CLIENTE ve solo su sucursal y no puede crear → 403", async () => {
    const { token, clienteId, sucursalId } = await crearEmpresa(app);
    await crearSucursal(app, token, "Otra");
    const cl = await crearUsuario("CLIENTE", { clienteId, sucursalId });
    expect((await lista(cl.token)).map((s) => s.id)).toEqual([sucursalId]);
    expect((await request(app).post("/sucursales").set(auth(cl.token)).send({ nombre: "Z", provincia: "X", direccion: "Y" })).status).toBe(403);
  });

  it("PATCH de sucursal de otra empresa o inexistente → 404; datos inválidos → 400", async () => {
    const a = await crearEmpresa(app);
    const b = await crearEmpresa(app);
    const { id } = await crearSucursal(app, a.token, "Solo A");
    expect((await request(app).patch(`/sucursales/${id}`).set(auth(b.token)).send({ nombre: "Robo" })).status).toBe(404);
    expect((await request(app).patch("/sucursales/abc").set(auth(a.token)).send({})).status).toBe(404);
    expect((await request(app).patch(`/sucursales/${id}`).set(auth(a.token)).send({ estado: "X" })).status).toBe(400);
  });

  it("cuenta usuarios y pedidos del mes por sucursal", async () => {
    const { token, clienteId, sucursalId } = await crearEmpresa(app);
    const cl = await crearUsuario("CLIENTE", { clienteId, sucursalId });
    const pedido = { origenProvincia: "A", origenDireccion: "A", destinoProvincia: "B", destinoDireccion: "B", fechaRecogida: new Date(), fechaEntregaRequerida: new Date(), pesoKg: 1, volumenM3: 1, bultos: 1, estado: "PENDIENTE", creadoPorId: cl.id };
    await prisma.pedido.create({ data: pedido });
    await prisma.pedido.create({ data: { ...pedido, creadoEn: new Date(2020, 0, 5) } });
    expect((await lista(token))[0]).toMatchObject({ esPrincipal: true, usuarios: 2, pedidosMes: 1 });
  });
});
