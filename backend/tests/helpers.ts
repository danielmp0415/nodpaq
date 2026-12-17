import { vi } from "vitest";
import type { Express } from "express";
import bcrypt from "bcryptjs";
import request, { type Response } from "supertest";
import { prisma } from "../src/db.js";
import type { Rol } from "../src/core/auth/roles.js";
import { firmarToken, type UsuarioSesion } from "../src/core/auth/sesion.js";
import { EstadoTransportista } from "../src/core/estados.js";

let n = 0;
const unico = () => ++n;
const nulos = { clienteId: null, sucursalId: null, transportistaId: null, conductorId: null };

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type Cookie = "sesion" | "dispositivo";
const setCookies = (r: Response) => (r.headers["set-cookie"] as unknown as string[] | undefined) ?? [];
/** La línea Set-Cookie de esa cookie (su nombre lleva el puerto del frontend), o undefined si la respuesta no la envía. */
export const setCookieDe = (r: Response, cookie: Cookie) => setCookies(r).find((c) => new RegExp(`^${cookie}(_\\d+)?=`).test(c));
/** El valor de la cookie: el token que antes venía en el JSON. */
export function cookieDe(r: Response, cookie: Cookie): string {
  const valor = setCookieDe(r, cookie)?.split(";")[0].split("=")[1];
  if (!valor) throw new Error(`La respuesta (${r.status}) no envía la cookie ${cookie}`);
  return valor;
}
/** Cabecera Cookie con todo lo que envió `r`, como la mandaría el navegador. */
export const conCookie = (r: Response) => ({ Cookie: setCookies(r).map((c) => c.split(";")[0]).join("; ") });

export const datosEmpresa = (extra: Record<string, unknown> = {}) => {
  const k = unico();
  return {
    razonSocial: `Empresa ${k}, SRL`,
    rnc: `1310000${String(k).padStart(4, "0")}`,
    contacto: "Ana Pérez",
    correoEmpresa: `empresa${k}@ozama.do`,
    sucursal: { nombre: "Principal", provincia: "Santo Domingo", direccion: "Av. 27 de Febrero 1" },
    nombreUsuario: "Ana Pérez",
    email: `admin${k}@ozama.do`,
    password: "secreta123",
    aceptaTerminos: true,
    ...extra,
  };
};

export const datosTransportista = (extra: Record<string, unknown> = {}) => {
  const k = unico();
  return {
    razonSocial: `Transportes ${k}, SRL`,
    rnc: `1320000${String(k).padStart(4, "0")}`,
    contacto: "Luis Gómez",
    correoEmpresa: `transp${k}@carga.do`,
    provincia: "Santiago",
    direccion: "Calle 1",
    nombreUsuario: "Luis Gómez",
    email: `luis${k}@carga.do`,
    password: "secreta123",
    aceptaTerminos: true,
    ...extra,
  };
};

async function registrar(app: Express, ruta: string, datos: { email: string }): Promise<string> {
  const res = await request(app).post(`/auth/registro/${ruta}`).send(datos);
  if (res.status !== 201) throw new Error(`Registro falló (${res.status}): ${JSON.stringify(res.body)}`);
  return cookieDe(res, "sesion");
}

export async function crearEmpresa(app: Express, datos: Record<string, unknown> = {}) {
  const d = datosEmpresa(datos);
  const token = await registrar(app, "empresa", d);
  const u = await prisma.usuarioCliente.findUniqueOrThrow({ where: { correo: d.email } });
  return { token, clienteId: u.empresaId, sucursalId: u.sucursalId! };
}

/** Como al registrarse, la empresa no tiene tarjeta: las pruebas que cobran le dan una predeterminada. */
export const conTarjeta = (empresaId: number) =>
  prisma.tarjeta.create({
    data: { empresaId, marca: "VISA", ultimos4: "4242", mesVencimiento: 12, anioVencimiento: 2099, titular: "Ana Pérez", token: "tok_prueba", predeterminada: true },
  });

export async function crearTransportista(app: Express, { aprobado = true } = {}) {
  const d = datosTransportista();
  const token = await registrar(app, "transportista", d);
  const u = await prisma.usuarioTransportista.findUniqueOrThrow({ where: { correo: d.email } });
  if (aprobado) await prisma.transportista.update({ where: { id: u.transportistaId }, data: { estado: EstadoTransportista.APROBADO } });
  return { token, transportistaId: u.transportistaId };
}

type Org = { clienteId?: number; sucursalId?: number; transportistaId?: number };
const base = async (tipo: string) => {
  const k = unico();
  const { id } = await prisma.tipoUsuario.findUniqueOrThrow({ where: { nombre: tipo } });
  return { nombre: "Usuario", correo: `u${k}@x.do`, usuario: `u${k}@x.do`, clave: await bcrypt.hash("secreta123", 4), estado: "ACTIVO", tipoUsuarioId: id };
};

const crearConductor = (transportistaId: number) =>
  prisma.conductor.create({ data: { transportistaId, nombre: "Cond", cedula: `00${unico()}`.padEnd(11, "0"), licencia: "L-1" } });

async function sesionTransportista(rol: "CONDUCTOR" | "ADMIN_TRANSPORTISTA", transportistaId: number): Promise<UsuarioSesion> {
  const conductor = rol === "CONDUCTOR" ? await crearConductor(transportistaId) : null;
  const tipo = rol === "CONDUCTOR" ? "Conductor" : "Transportista Admin";
  const u = await prisma.usuarioTransportista.create({
    data: { ...(await base(tipo)), transportistaId, conductorId: conductor?.id ?? null },
  });
  return { ...nulos, id: u.id, tabla: "transportista", rol, version: u.versionSesion, transportistaId, conductorId: u.conductorId };
}

async function sesionCliente(rol: "ADMIN_CLIENTE" | "CLIENTE", org: Org): Promise<UsuarioSesion> {
  const tipo = rol === "ADMIN_CLIENTE" ? "Cliente Administrador" : "Cliente Operador";
  const u = await prisma.usuarioCliente.create({
    data: { ...(await base(tipo)), empresaId: org.clienteId!, sucursalId: org.sucursalId ?? null },
  });
  return { ...nulos, id: u.id, tabla: "cliente", rol, version: u.versionSesion, clienteId: u.empresaId, sucursalId: u.sucursalId };
}

// Crea el usuario con prisma en la tabla y con el tipo que corresponden al rol, y devuelve un token firmado.
export async function crearUsuario(rol: Rol, org: Org = {}): Promise<{ token: string; id: number }> {
  let sesion: UsuarioSesion;
  if (rol === "ADMIN_PLATAFORMA") {
    const u = await prisma.usuarioAdmin.create({ data: await base("Administrador") });
    sesion = { ...nulos, id: u.id, tabla: "admin", rol, version: u.versionSesion };
  } else if (rol === "CONDUCTOR" || rol === "ADMIN_TRANSPORTISTA") {
    sesion = await sesionTransportista(rol, org.transportistaId!);
  } else {
    sesion = await sesionCliente(rol, org);
  }
  return { token: firmarToken(sesion), id: sesion.id };
}

export type NuevoCamion = { placa: string; capacidadVolumenM3: number; capacidadPesoKg: number; costoPorKm: number };

export async function crearCamion(app: Express, token: string, datos: Partial<NuevoCamion> = {}): Promise<{ placa: string }> {
  const cuerpo = { placa: `P${unico()}`, capacidadVolumenM3: 30, capacidadPesoKg: 10000, costoPorKm: 5000, ...datos };
  const res = await request(app).post("/camiones").set(auth(token)).send(cuerpo);
  if (res.status !== 201) throw new Error(`Camión falló (${res.status}): ${JSON.stringify(res.body)}`);
  return { placa: (res.body as { placa: string }).placa };
}

export async function crearSucursal(app: Express, token: string, nombre: string): Promise<{ id: number }> {
  const res = await request(app).post("/sucursales").set(auth(token)).send({ nombre, provincia: "Santiago", direccion: "Calle 2" });
  if (res.status !== 201) throw new Error(`Sucursal falló (${res.status}): ${JSON.stringify(res.body)}`);
  return { id: (res.body as { id: number }).id };
}

// Fecha local de hoy + `dias`, como YYYY-MM-DD.
export const fechaEnDias = (dias: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Zona Industrial de Herrera → Villa Mella (Santo Domingo), recogida pasado mañana.
export const nuevoPedido = (extra: Record<string, unknown> = {}) => ({
  origen: { direccion: "Av. Isabel Aguiar 120, Herrera", provincia: "Santo Domingo", lat: 18.48, lng: -69.965 },
  destino: { direccion: "Av. Hermanas Mirabal, Villa Mella", provincia: "Santo Domingo", lat: 18.555, lng: -69.9 },
  volumenM3: 2,
  pesoKg: 1000,
  bultos: 10,
  fechaRecogida: fechaEnDias(2),
  destinatario: { nombre: "Ana Pérez", telefono: "809-555-0101" },
  ...extra,
});

/** Silencia console.log y devuelve una función con los eventos de valor («Evento») escritos hasta ese momento. */
export function espiarEventos(): () => Record<string, unknown>[] {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  return () => log.mock.calls.map(([l]) => JSON.parse(String(l)) as Record<string, unknown>).filter((l) => l.mensaje === "Evento");
}
