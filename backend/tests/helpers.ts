import type { Express } from "express";
import bcrypt from "bcryptjs";
import request from "supertest";
import { prisma } from "../src/db.js";
import type { Rol } from "../src/core/auth/roles.js";
import { firmarToken, type UsuarioSesion } from "../src/core/auth/sesion.js";
import { EstadoTransportista } from "../src/core/estados.js";

let n = 0;
const unico = () => ++n;
const nulos = { clienteId: null, sucursalId: null, transportistaId: null, conductorId: null };

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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
    ...extra,
  };
};

export async function crearEmpresa(app: Express, datos: Record<string, unknown> = {}) {
  const res = await request(app).post("/auth/registro/empresa").send(datosEmpresa(datos));
  const u = await prisma.usuarioCliente.findFirstOrThrow({ orderBy: { id: "desc" } });
  return { token: (res.body as { token: string }).token, clienteId: u.empresaId, sucursalId: u.sucursalId! };
}

export async function crearTransportista(app: Express, { aprobado = true } = {}) {
  const res = await request(app).post("/auth/registro/transportista").send(datosTransportista());
  const u = await prisma.usuarioTransportista.findFirstOrThrow({ orderBy: { id: "desc" } });
  if (aprobado) await prisma.transportista.update({ where: { id: u.transportistaId }, data: { estado: EstadoTransportista.APROBADO } });
  return { token: (res.body as { token: string }).token, transportistaId: u.transportistaId };
}

type Org = { clienteId?: number; sucursalId?: number; transportistaId?: number };
const base = async (tipo: string) => {
  const k = unico();
  const { id } = await prisma.tipoUsuario.findUniqueOrThrow({ where: { nombre: tipo } });
  return { nombre: "Usuario", correo: `u${k}@x.do`, usuario: `u${k}@x.do`, clave: await bcrypt.hash("secreta123", 4), estado: "ACTIVO", tipoUsuarioId: id };
};

// Crea el usuario con prisma en la tabla del rol (como un alta directa) y devuelve un token firmado.
export async function crearUsuario(rol: Rol, org: Org = {}): Promise<{ token: string; id: number }> {
  let sesion: UsuarioSesion;
  if (rol === "ADMIN_PLATAFORMA") {
    const u = await prisma.usuarioAdmin.create({ data: await base("Administrador") });
    sesion = { ...nulos, id: u.id, tabla: "admin", rol };
  } else if (rol === "CONDUCTOR") {
    const c = await prisma.conductor.create({
      data: { transportistaId: org.transportistaId!, nombre: "Cond", cedula: `00${unico()}`.padEnd(11, "0"), licencia: "L-1" },
    });
    const u = await prisma.usuarioTransportista.create({
      data: { ...(await base("Conductor")), transportistaId: org.transportistaId!, conductorId: c.id },
    });
    sesion = { ...nulos, id: u.id, tabla: "transportista", rol, transportistaId: u.transportistaId, conductorId: c.id };
  } else {
    const u = await prisma.usuarioCliente.create({
      data: { ...(await base("Cliente Operador")), empresaId: org.clienteId!, sucursalId: org.sucursalId ?? null },
    });
    sesion = { ...nulos, id: u.id, tabla: "cliente", rol, clienteId: u.empresaId, sucursalId: u.sucursalId };
  }
  return { token: firmarToken(sesion), id: sesion.id };
}
