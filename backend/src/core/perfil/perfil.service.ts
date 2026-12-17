import bcrypt from "bcryptjs";
import type { Empresa, Prisma, Sucursal, Transportista } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { COSTO_BCRYPT } from "../auth/auth.service.js";
import { olvidarDispositivos } from "../auth/dos-pasos.service.js";
import { firmarToken, type UsuarioSesion } from "../auth/sesion.js";
import { actualizarUsuario, exigirClave, revocarSesiones } from "../auth/usuarios.js";

type Organizacion = {
  tipo: "EMPRESA" | "TRANSPORTISTA";
  id: number;
  nombre: string;
  rnc: string;
  contacto: string | null;
  correo: string | null;
  provincia?: string | null;
  direccion?: string | null;
  estado: string;
  cuentaBancaria?: CuentaBancariaDTO | null;
  logo?: boolean; // la empresa subió un logo (se pide en GET /perfil/logo)
};
export type CuentaBancariaDTO = { banco: string; tipo: string; titular: string; ultimos4: string };
export type CuentaBancaria = { banco: string; tipo: string; numero: string; titular: string; password: string };
export type PerfilDTO = {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  rol: string;
  dosPasosActivo: boolean;
  organizacion: Organizacion | null;
  sucursal: { id: number; nombre: string } | null;
  conductor: { cedula: string; licencia: string } | null;
};
export type CambiosPerfil = {
  nombre?: string | undefined;
  telefono?: string | undefined;
  organizacion?: { contacto?: string | undefined; correo?: string | undefined; provincia?: string | undefined; direccion?: string | undefined } | undefined;
};

type FilaUsuario = { id: number; nombre: string; correo: string; telefono: string | null; dosPasos: boolean };
const base = (u: UsuarioSesion, f: FilaUsuario) => ({
  id: f.id, nombre: f.nombre, email: f.correo, telefono: f.telefono, rol: u.rol, dosPasosActivo: f.dosPasos,
});
const orgEmpresa = (e: Empresa): Organizacion => ({ tipo: "EMPRESA", id: e.id, nombre: e.nombre, rnc: e.rnc, contacto: e.contacto, correo: e.correo, estado: e.estado, logo: e.logo !== null });
// El número completo no sale del backend: solo los últimos 4 para reconocer la cuenta.
const cuentaDe = ({ banco, tipoCuenta, titularCuenta, cuentaBancaria }: Transportista): CuentaBancariaDTO | null =>
  banco && tipoCuenta && titularCuenta && cuentaBancaria ? { banco, tipo: tipoCuenta, titular: titularCuenta, ultimos4: cuentaBancaria.slice(-4) } : null;
const orgTransportista = (t: Transportista): Organizacion => ({
  tipo: "TRANSPORTISTA", id: t.id, nombre: t.nombre, rnc: t.rnc, contacto: t.contacto, correo: t.correo, provincia: t.provincia, direccion: t.direccion, estado: t.estado,
  cuentaBancaria: cuentaDe(t),
});
const resumen = (s: Sucursal | null) => (s ? { id: s.id, nombre: s.nombre } : null);

export async function obtenerPerfil(u: UsuarioSesion): Promise<PerfilDTO> {
  const where = { id: u.id };
  if (u.tabla === "cliente") {
    const f = await prisma.usuarioCliente.findUniqueOrThrow({ where, include: { empresa: true, sucursal: true } });
    return { ...base(u, f), organizacion: orgEmpresa(f.empresa), sucursal: resumen(f.sucursal), conductor: null };
  }
  if (u.tabla === "transportista") {
    const f = await prisma.usuarioTransportista.findUniqueOrThrow({ where, include: { transportista: true, conductor: true } });
    const conductor = f.conductor ? { cedula: f.conductor.cedula, licencia: f.conductor.licencia } : null;
    return { ...base(u, f), organizacion: orgTransportista(f.transportista), sucursal: null, conductor };
  }
  return { ...base(u, await prisma.usuarioAdmin.findUniqueOrThrow({ where })), organizacion: null, sucursal: null, conductor: null };
}

export async function actualizarPerfil(u: UsuarioSesion, { organizacion, ...usuario }: CambiosPerfil): Promise<PerfilDTO> {
  await prisma.$transaction(async (tx) => {
    await actualizarUsuario(u, usuario, tx);
    if (!organizacion) return;
    if (u.rol === "ADMIN_CLIENTE") await tx.empresa.update({ where: { id: u.clienteId ?? -1 }, data: organizacion });
    else if (u.rol === "ADMIN_TRANSPORTISTA") await tx.transportista.update({ where: { id: u.transportistaId ?? -1 }, data: organizacion });
    else throw new AppError(403, "No autorizado");
  });
  return obtenerPerfil(u);
}

/** Cuenta a la que se le paga al transportista el servicio de sus conductores. Pide la contraseña: con una sesión robada no se desvían los pagos. */
export async function guardarCuentaBancaria(u: UsuarioSesion, c: CuentaBancaria): Promise<PerfilDTO> {
  await exigirClave(u, c.password);
  await prisma.transportista.update({
    where: { id: u.transportistaId ?? -1 },
    data: { banco: c.banco, tipoCuenta: c.tipo, cuentaBancaria: c.numero, titularCuenta: c.titular },
  });
  return obtenerPerfil(u);
}

// Cambia la clave y mata todas las demás sesiones y dispositivos; devuelve el token de la sesión actual, ya renovado.
export async function cambiarPassword(u: UsuarioSesion, d: { actual: string; nueva: string }): Promise<string> {
  await exigirClave(u, d.actual, "La contraseña actual no es correcta");
  const hash = await bcrypt.hash(d.nueva, COSTO_BCRYPT);
  return renovarSesion(u, (tx) => actualizarUsuario(u, { clave: hash }, tx));
}

/** «Cerrar las demás sesiones»: igual que al cambiar la clave, sin tocarla. */
export async function cerrarOtrasSesiones(u: UsuarioSesion, password: string): Promise<string> {
  await exigirClave(u, password, "La contraseña no es correcta");
  return renovarSesion(u, () => Promise.resolve());
}

// Revoca los tokens y los dispositivos recordados (junto con `antes`, en la misma transacción) y firma el de esta sesión.
async function renovarSesion(u: UsuarioSesion, antes: (tx: Prisma.TransactionClient) => Promise<unknown>): Promise<string> {
  const version = await prisma.$transaction(async (tx) => {
    await antes(tx);
    await olvidarDispositivos(u, tx);
    return revocarSesiones(u, tx);
  });
  const { id, tabla, rol, clienteId, sucursalId, transportistaId, conductorId } = u; // sin iat/exp del token viejo
  return firmarToken({ id, tabla, rol, version, clienteId, sucursalId, transportistaId, conductorId });
}
