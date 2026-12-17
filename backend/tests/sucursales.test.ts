import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { contactosDePedidos } from "../src/core/pedidos/pedidos.consultas.js";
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

const pedidoMinimo = (creadoPorId: number) => ({
  origenProvincia: "A", origenDireccion: "A", destinoProvincia: "B", destinoDireccion: "B", fechaRecogida: new Date(), fechaEntregaRequerida: new Date(),
  pesoKg: 1, volumenM3: 1, bultos: 1, estado: "PENDIENTE", creadoPorId,
});

describe("encargado y estado de la sucursal (Tarea 10)", () => {
  const estado = (token: string, id: number, activa: boolean) => request(app).patch(`/sucursales/${id}/estado`).set(auth(token)).send({ activa });
  const encargar = (token: string, id: number, encargadoId: number | null) => request(app).patch(`/sucursales/${id}`).set(auth(token)).send({ encargadoId });

  it("desactivar: la principal 409; con un pedido en curso 409 y dice qué falta; sin usuarios ni pedidos 200; inactiva no se asigna", async () => {
    const e = await crearEmpresa(app);
    const principal = (await lista(e.token)).find((s) => s.esPrincipal)!;
    expect((await estado(e.token, principal.id, false)).body).toEqual({ error: "La sucursal principal no se puede desactivar" });
    const norte = await crearSucursal(app, e.token, "Norte");
    const cl = await crearUsuario("CLIENTE", { clienteId: e.clienteId, sucursalId: norte.id });
    const { id: pedidoId } = await prisma.pedido.create({ data: { ...pedidoMinimo(cl.id), estado: "PROGRAMADO" } });
    const r = await estado(e.token, norte.id, false);
    expect(r.status).toBe(409);
    expect((r.body as { error: string }).error).toBe("Tiene 1 pedido en curso y 1 usuario activo o invitado");
    await prisma.pedido.update({ where: { id: pedidoId }, data: { estado: "ENTREGADO" } });
    await prisma.usuarioCliente.update({ where: { id: cl.id }, data: { estado: "INACTIVO" } });
    const ok = await estado(e.token, norte.id, false);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ estado: "INACTIVA" });
    const asignar = await request(app).patch(`/operadores/${cl.id}`).set(auth(e.token)).send({ sucursalId: norte.id });
    expect(asignar.status).toBe(409);
    expect((await estado(e.token, norte.id, true)).body).toMatchObject({ estado: "ACTIVA" });
  });

  it("el encargado es un usuario ACTIVO de esa sucursal; de otra da 400; su teléfono es el contacto de recogida", async () => {
    const e = await crearEmpresa(app);
    const norte = await crearSucursal(app, e.token, "Norte");
    const sur = await crearSucursal(app, e.token, "Sur");
    const deNorte = await crearUsuario("CLIENTE", { clienteId: e.clienteId, sucursalId: norte.id });
    const deSur = await crearUsuario("CLIENTE", { clienteId: e.clienteId, sucursalId: sur.id });
    const mal = await encargar(e.token, norte.id, deSur.id);
    expect(mal.status).toBe(400);
    expect(mal.body).toEqual({ error: "El encargado debe ser un usuario activo de esta sucursal" });
    await prisma.usuarioCliente.update({ where: { id: deNorte.id }, data: { nombre: "Marta Encargada", telefono: "809-555-0101" } });
    const ok = await encargar(e.token, norte.id, deNorte.id);
    expect(ok.body).toMatchObject({ encargado: { id: deNorte.id, nombre: "Marta Encargada", telefono: "809-555-0101" } });
    const { id } = await prisma.pedido.create({ data: pedidoMinimo(deSur.id) });
    await prisma.usuarioCliente.update({ where: { id: deSur.id }, data: { sucursalId: norte.id } });
    expect((await contactosDePedidos([id])).get(id)?.recogida).toMatchObject({ nombre: "Marta Encargada", telefono: "809-555-0101" });
    expect((await encargar(e.token, norte.id, null)).body).toMatchObject({ encargado: null });
    await encargar(e.token, norte.id, deNorte.id);
    await request(app).patch(`/operadores/${deNorte.id}`).set(auth(e.token)).send({ activo: false });
    expect((await lista(e.token)).find((s) => s.id === norte.id)).toMatchObject({ encargado: null }); // desactivado, deja de ser encargado
  });
});
