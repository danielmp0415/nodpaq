import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { buscarCamionDisponible } from "../src/core/camiones/camiones.service.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, cookieDe, crearCamion, crearEmpresa, crearSucursal, crearTransportista, crearUsuario } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const app = createApp();
const login = (email: string, password: string) => request(app).post("/auth/login").send({ email, password });
const tokenEnviado = () => {
  const texto = vi.mocked(enviarCorreo).mock.lastCall![0].texto;
  return new URL(texto.match(/https?:\S+/)![0]).searchParams.get("token")!;
};
// Acepta la invitación (elige clave) e inicia sesión.
async function aceptarInvitacion(email: string): Promise<{ token: string; rol: string }> {
  expect((await request(app).post("/auth/restablecer").send({ token: tokenEnviado(), password: "nueva12345" })).status).toBe(204);
  const r = await login(email, "nueva12345");
  expect(r.status).toBe(200);
  return { token: cookieDe(r, "sesion"), rol: (r.body as { rol: string }).rol };
}

beforeEach(() => {
  vi.mocked(enviarCorreo).mockReset();
  vi.mocked(enviarCorreo).mockResolvedValue(undefined);
});

describe("operadores de la empresa", () => {
  const operador = (sucursalId: number, extra: Record<string, unknown> = {}) => ({ nombre: "Ana Operadora", email: "Ana@Ozama.do", sucursalId, ...extra });

  it("el admin invita a un operador: recibe enlace, elige clave y entra con rol CLIENTE en su sucursal", async () => {
    const e = await crearEmpresa(app);
    const norte = await crearSucursal(app, e.token, "Norte");
    const r = await request(app).post("/operadores").set(auth(e.token)).send(operador(norte.id));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ nombre: "Ana Operadora", email: "ana@ozama.do", activo: true, sucursal: { id: norte.id, nombre: "Norte" } });
    expect(vi.mocked(enviarCorreo).mock.lastCall![0]).toMatchObject({ para: "ana@ozama.do", asunto: expect.stringContaining("invitaron") as string });
    expect((await login("ana@ozama.do", "secreta123")).status).toBe(401);
    const sesion = await aceptarInvitacion("ana@ozama.do");
    expect(sesion.rol).toBe("CLIENTE");
    const lista = await request(app).get("/sucursales").set(auth(sesion.token));
    expect((lista.body as { id: number }[]).map((s) => s.id)).toEqual([norte.id]);
  });

  it("lista solo los operadores de su empresa, sin el admin", async () => {
    const e = await crearEmpresa(app);
    const otra = await crearEmpresa(app);
    await request(app).post("/operadores").set(auth(e.token)).send(operador(e.sucursalId));
    await request(app).post("/operadores").set(auth(otra.token)).send(operador(otra.sucursalId, { email: "otro@ozama.do" }));
    const r = await request(app).get("/operadores").set(auth(e.token));
    expect((r.body as { email: string }[]).map((u) => u.email)).toEqual(["ana@ozama.do"]);
  });

  it("rechaza sucursal ajena, correo repetido y a quien no es admin del cliente", async () => {
    const e = await crearEmpresa(app);
    const otra = await crearEmpresa(app);
    expect((await request(app).post("/operadores").set(auth(e.token)).send(operador(otra.sucursalId))).status).toBe(404);
    await request(app).post("/operadores").set(auth(e.token)).send(operador(e.sucursalId));
    const repetido = await request(app).post("/operadores").set(auth(e.token)).send(operador(e.sucursalId));
    expect(repetido.status).toBe(409);
    const { token } = await crearUsuario("CLIENTE", { clienteId: e.clienteId, sucursalId: e.sucursalId });
    expect((await request(app).get("/operadores").set(auth(token))).status).toBe(403);
  });

  it("desactivar le cierra la sesión; moverlo de sucursal obliga a entrar de nuevo", async () => {
    const e = await crearEmpresa(app);
    const sur = await crearSucursal(app, e.token, "Sur");
    const { id } = (await request(app).post("/operadores").set(auth(e.token)).send(operador(e.sucursalId))).body as { id: number };
    const { token } = await aceptarInvitacion("ana@ozama.do");
    const perfil = (t: string) => request(app).get("/sucursales").set(auth(t));
    const cambiar = (body: object) => request(app).patch(`/operadores/${id}`).set(auth(e.token)).send(body);

    expect((await cambiar({ sucursalId: sur.id })).body).toMatchObject({ sucursal: { id: sur.id } });
    expect((await perfil(token)).status).toBe(401);
    const nuevo = cookieDe(await login("ana@ozama.do", "nueva12345"), "sesion");
    expect((await perfil(nuevo)).body).toMatchObject([{ id: sur.id }]);

    expect((await cambiar({ activo: false })).body).toMatchObject({ activo: false });
    expect((await perfil(nuevo)).status).toBe(401);
    expect((await login("ana@ozama.do", "nueva12345")).status).toBe(401);
    await cambiar({ activo: true });
    expect((await perfil(nuevo)).status).toBe(401); // el token de antes de desactivarlo no revive
    expect((await login("ana@ozama.do", "nueva12345")).status).toBe(200);
  });

  it("no toca operadores de otra empresa ni al admin", async () => {
    const e = await crearEmpresa(app);
    const otra = await crearEmpresa(app);
    const ajeno = (await request(app).post("/operadores").set(auth(otra.token)).send(operador(otra.sucursalId))).body as { id: number };
    expect((await request(app).patch(`/operadores/${ajeno.id}`).set(auth(e.token)).send({ activo: false })).status).toBe(404);
    const admin = await prisma.usuarioCliente.findFirstOrThrow({ where: { empresaId: e.clienteId } });
    expect((await request(app).patch(`/operadores/${admin.id}`).set(auth(e.token)).send({ activo: false })).status).toBe(404);
  });
});

describe("conductores del transportista", () => {
  const conductor = (extra: Record<string, unknown> = {}) => ({ nombre: "Luis Chofer", email: "luis@carga.do", cedula: "001-1234567-8", licencia: "LIC-1", ...extra });
  const activo = (token: string, id: number, valor: boolean) => request(app).patch(`/conductores/${id}`).set(auth(token)).send({ activo: valor });

  it("el admin da de alta un conductor que entra con rol CONDUCTOR tras aceptar la invitación", async () => {
    const t = await crearTransportista(app);
    const r = await request(app).post("/conductores").set(auth(t.token)).send(conductor());
    expect(r.status).toBe(201);
    const fila = await prisma.conductor.findUniqueOrThrow({ where: { id: (r.body as { id: number }).id } });
    expect(fila).toMatchObject({ transportistaId: t.transportistaId, cedula: "00112345678", nombre: "Luis Chofer" });
    const lista = (await request(app).get("/conductores").set(auth(t.token))).body as { usuario: unknown }[];
    expect(lista[0].usuario).toMatchObject({ email: "luis@carga.do", activo: true });
    expect((await aceptarInvitacion("luis@carga.do")).rol).toBe("CONDUCTOR");
  });

  it("rechaza cédula mal escrita o repetida y correo repetido", async () => {
    const t = await crearTransportista(app);
    const crear = (extra: Record<string, unknown>) => request(app).post("/conductores").set(auth(t.token)).send(conductor(extra));
    expect((await crear({ cedula: "123" })).status).toBe(400);
    await crear({});
    const cedula = await crear({ email: "otro@carga.do" });
    expect(cedula.status).toBe(409);
    expect((cedula.body as { error: string }).error).toMatch(/cédula/);
    expect((await crear({ cedula: "00299999999" })).status).toBe(409);
  });

  it("no se desactiva con rutas pendientes; desactivado no recibe rutas nuevas", async () => {
    const t = await crearTransportista(app);
    const { placa } = await crearCamion(app, t.token);
    const { id } = (await request(app).post("/conductores").set(auth(t.token)).send(conductor())).body as { id: number };
    const ruta = await prisma.ruta.create({
      data: { origenProvincia: "A", destinoProvincia: "B", fechaSalida: new Date(2030, 0, 1), llegadaEstimada: new Date(2030, 0, 1), tarifaKg: 1, tarifaM3: 1, estado: "PROGRAMADA", camionPlaca: placa, conductorId: id },
    });
    expect((await activo(t.token, id, false)).status).toBe(409);
    await prisma.ruta.update({ where: { id: ruta.id }, data: { estado: "COMPLETADA" } });
    expect((await activo(t.token, id, false)).status).toBe(204);
    expect((await login("luis@carga.do", "cualquiera1")).status).toBe(401);
    const busqueda = { carga: { pesoKg: 1, volumenM3: 1 }, excluirPlacas: [], fecha: new Date(2030, 5, 10, 9) };
    expect(await buscarCamionDisponible(busqueda)).toBeNull();
    expect((await activo(t.token, id, true)).status).toBe(204);
    expect(await buscarCamionDisponible(busqueda)).toMatchObject({ conductorId: id });
  });

  it("al desactivar un conductor su token deja de valer, también si luego lo reactivan", async () => {
    const t = await crearTransportista(app);
    const { id } = (await request(app).post("/conductores").set(auth(t.token)).send(conductor())).body as { id: number };
    const { token } = await aceptarInvitacion("luis@carga.do");
    const rutas = () => request(app).get("/rutas").set(auth(token));
    expect((await rutas()).status).toBe(200);
    await activo(t.token, id, false);
    await activo(t.token, id, true);
    expect((await rutas()).status).toBe(401);
  });

  it("solo sus propios conductores, y solo los que tienen usuario", async () => {
    const t = await crearTransportista(app);
    const otra = await crearTransportista(app);
    const { id } = (await request(app).post("/conductores").set(auth(otra.token)).send(conductor())).body as { id: number };
    expect((await activo(t.token, id, false)).status).toBe(404);
    const sinUsuario = await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "Viejo", cedula: "00300000000", licencia: "L" } });
    expect((await activo(t.token, sinUsuario.id, false)).status).toBe(409);
  });
});
