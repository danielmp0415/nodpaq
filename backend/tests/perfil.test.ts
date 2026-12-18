import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { auth, conCookie, cookieDe, crearEmpresa, crearTransportista, crearUsuario } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

const app = createApp();
const get = (token: string) => request(app).get("/perfil").set(auth(token));
const patch = (token: string, cuerpo: object) => request(app).patch("/perfil").set(auth(token)).send(cuerpo);

beforeEach(() => {
  vi.mocked(enviarCorreo).mockReset();
  vi.mocked(enviarCorreo).mockResolvedValue(undefined);
});

describe("perfil", () => {
  it("GET /perfil de ADMIN_CLIENTE trae la empresa con RNC y su sucursal; PATCH actualiza usuario y organización", async () => {
    const { token } = await crearEmpresa(app);
    expect((await get(token)).body).toMatchObject({
      rol: "ADMIN_CLIENTE", dosPasosActivo: false, conductor: null,
      organizacion: { tipo: "EMPRESA", rnc: expect.stringMatching(/^1310000/) as string, contacto: "Ana Pérez" },
      sucursal: { nombre: "Principal" },
    });
    const r = await patch(token, { nombre: "Ana M.", telefono: "8095550000", organizacion: { contacto: "Luis", correo: "nuevo@ozama.do" } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ nombre: "Ana M.", telefono: "8095550000", organizacion: { contacto: "Luis", correo: "nuevo@ozama.do" } });
  });

  it("ADMIN_TRANSPORTISTA registra su cuenta bancaria; solo se devuelven los últimos 4; nadie más puede", async () => {
    const { token, transportistaId } = await crearTransportista(app);
    expect((await get(token)).body).toMatchObject({ organizacion: { cuentaBancaria: null } });
    const cuenta = { banco: "Banreservas", tipo: "AHORROS", numero: "960-123-4567", titular: "Transportes, SRL", password: "secreta123" };
    const malaClave = await request(app).put("/perfil/cuenta-bancaria").set(auth(token)).send({ ...cuenta, password: "otra" });
    expect(malaClave.status).toBe(401);
    const r = await request(app).put("/perfil/cuenta-bancaria").set(auth(token)).send(cuenta);
    expect(r.body).toMatchObject({ organizacion: { cuentaBancaria: { banco: "Banreservas", tipo: "AHORROS", titular: "Transportes, SRL", ultimos4: "4567" } } });
    expect(JSON.stringify(r.body)).not.toContain("9601234567");
    expect((await prisma.transportista.findUniqueOrThrow({ where: { id: transportistaId } })).cuentaBancaria).toBe("9601234567");
    expect((await request(app).put("/perfil/cuenta-bancaria").set(auth(token)).send({ ...cuenta, tipo: "OTRA" })).status).toBe(400);
    expect((await request(app).put("/perfil/cuenta-bancaria").set(auth(token)).send({ ...cuenta, numero: "12" })).status).toBe(400);
    const conductor = (await crearUsuario("CONDUCTOR", { transportistaId })).token;
    expect((await request(app).put("/perfil/cuenta-bancaria").set(auth(conductor)).send(cuenta)).status).toBe(403);
    const empresa = (await crearEmpresa(app)).token;
    expect((await request(app).put("/perfil/cuenta-bancaria").set(auth(empresa)).send(cuenta)).status).toBe(403);
  });

  it("ADMIN_TRANSPORTISTA edita provincia y dirección; el RNC o el correo de login no se aceptan", async () => {
    const { token } = await crearTransportista(app);
    const r = await patch(token, { organizacion: { provincia: "La Vega", direccion: "Calle 9" } });
    expect(r.body).toMatchObject({ organizacion: { tipo: "TRANSPORTISTA", provincia: "La Vega", direccion: "Calle 9", estado: "APROBADO" } });
    expect((await patch(token, { organizacion: { rnc: "1" } })).status).toBe(400);
    expect((await patch(token, { email: "x@y.do" })).status).toBe(400);
    expect((await patch(token, { organizacion: { correo: "no-es-correo" } })).status).toBe(400);
  });

  it("ADMIN_CLIENTE no puede enviar campos de transportista", async () => {
    const { token } = await crearEmpresa(app);
    expect((await patch(token, { organizacion: { provincia: "X" } })).status).toBe(400);
  });

  it("CLIENTE edita su nombre pero enviar organizacion → 403; ve su sucursal", async () => {
    const { clienteId, sucursalId } = await crearEmpresa(app);
    const { token } = await crearUsuario("CLIENTE", { clienteId, sucursalId });
    expect((await patch(token, { nombre: "Nuevo" })).body).toMatchObject({ nombre: "Nuevo", sucursal: { id: sucursalId }, organizacion: { tipo: "EMPRESA" } });
    expect((await patch(token, { organizacion: { contacto: "x" } })).status).toBe(403);
  });

  it("GET /perfil de CONDUCTOR trae su transportista y su licencia; de ADMIN_PLATAFORMA organizacion null", async () => {
    const { transportistaId } = await crearTransportista(app);
    const cond = await crearUsuario("CONDUCTOR", { transportistaId });
    expect((await get(cond.token)).body).toMatchObject({ organizacion: { tipo: "TRANSPORTISTA", id: transportistaId }, conductor: { licencia: "L-1" }, sucursal: null });
    expect((await patch(cond.token, { organizacion: {} })).status).toBe(403);
    const ap = await crearUsuario("ADMIN_PLATAFORMA");
    expect((await get(ap.token)).body).toMatchObject({ rol: "ADMIN_PLATAFORMA", organizacion: null, sucursal: null, conductor: null });
    expect((await patch(ap.token, { telefono: "809" })).body).toMatchObject({ telefono: "809" });
  });

  it("sin token → 401", async () => {
    expect((await request(app).get("/perfil")).status).toBe(401);
  });
});

describe("PATCH /perfil/password", () => {
  const cambiar = (token: string, actual: string, nueva: string) => request(app).patch("/perfil/password").set(auth(token)).send({ actual, nueva });

  it("actual errónea → 401; nueva corta → 400", async () => {
    const { token } = await crearEmpresa(app);
    const r = await cambiar(token, "mala", "otraclave123");
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: "La contraseña actual no es correcta" });
    expect((await cambiar(token, "secreta123", "corta")).status).toBe(400);
  });

  it("correcta → 204 con la cookie renovada: el viejo muere, el nuevo sirve, login con la nueva y el dispositivo recordado ya no salta el 2FA", async () => {
    const { token } = await crearEmpresa(app, { email: "pw@ozama.do" });
    await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: "secreta123" });
    const d = await request(app).post("/auth/login").send({ email: "pw@ozama.do", password: "secreta123" });
    const codigo = vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/\d{6}/)![0];
    const v = await request(app).post("/auth/verificar-codigo").send({ desafio: (d.body as { desafio: string }).desafio, codigo, recordar: true });

    const r = await cambiar(token, "secreta123", "nuevaclave123");
    expect(r.status).toBe(204);
    const nuevo = cookieDe(r, "sesion");
    expect((await get(token)).status).toBe(401);
    expect((await get(nuevo)).status).toBe(200);
    expect((await request(app).post("/auth/login").send({ email: "pw@ozama.do", password: "secreta123" })).status).toBe(401);
    const login = await request(app).post("/auth/login").set(conCookie(v)).send({ email: "pw@ozama.do", password: "nuevaclave123" });
    expect(login.body).toMatchObject({ requiereCodigo: true });
  });

  it("funciona para usuarios de transportista y admin", async () => {
    const { transportistaId } = await crearTransportista(app);
    for (const u of [await crearUsuario("CONDUCTOR", { transportistaId }), await crearUsuario("ADMIN_PLATAFORMA")]) {
      const r = await cambiar(u.token, "secreta123", "nuevaclave123");
      expect(r.status).toBe(204);
      expect((await get(cookieDe(r, "sesion"))).status).toBe(200);
    }
    expect(await prisma.usuarioAdmin.count({ where: { versionSesion: 1 } })).toBe(1);
  });
});

describe("logo de la empresa (Tarea 11)", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = (bytes: number) => Buffer.concat([PNG, Buffer.alloc(bytes)]);
  const subir = (token: string, datos: Buffer, nombre = "logo.png") => request(app).put("/perfil/logo").set(auth(token)).attach("logo", datos, nombre);
  const archivoDe = async (empresaId: number) => (await prisma.empresa.findUniqueOrThrow({ where: { id: empresaId } })).logo;

  it("PNG de más de 1 MB o GIF → 400; subir otro borra el anterior; el CL lo ve pero no lo cambia", async () => {
    const { existsSync } = await import("node:fs");
    const { rutaImagen } = await import("../src/lib/archivos.js");
    const e = await crearEmpresa(app);
    const grande = await subir(e.token, png(1.2 * 1024 * 1024));
    expect(grande.status).toBe(400);
    expect(grande.body).toEqual({ error: "El logo debe ser JPG o PNG de hasta 1 MB" });
    expect((await subir(e.token, Buffer.from("GIF89a....."), "logo.gif")).status).toBe(400);
    expect((await subir(e.token, png(100))).status).toBe(204);
    const primero = (await archivoDe(e.clienteId))!;
    expect((await subir(e.token, png(200))).status).toBe(204);
    expect(existsSync(rutaImagen(primero))).toBe(false);
    const cl = await crearUsuario("CLIENTE", { clienteId: e.clienteId, sucursalId: e.sucursalId });
    expect((await subir(cl.token, png(100))).status).toBe(403);
    const visto = await request(app).get("/perfil/logo").set(auth(cl.token));
    expect(visto.status).toBe(200);
    expect(visto.headers["content-type"]).toBe("image/png");
    expect((await request(app).get("/perfil").set(auth(e.token))).body).toMatchObject({ organizacion: { logo: true } });
  });

  it("quitar el logo borra el archivo; sin logo el GET da 204 (sin error en la consola); otros roles no tienen logo", async () => {
    const e = await crearEmpresa(app);
    expect((await request(app).get("/perfil/logo").set(auth(e.token))).status).toBe(204);
    await subir(e.token, png(100));
    expect((await request(app).delete("/perfil/logo").set(auth(e.token))).status).toBe(204);
    expect(await archivoDe(e.clienteId)).toBeNull();
    expect((await request(app).get("/perfil/logo").set(auth(e.token))).status).toBe(204);
    const t = await crearTransportista(app);
    expect((await request(app).get("/perfil/logo").set(auth(t.token))).status).toBe(403);
  });
});
