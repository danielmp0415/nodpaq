import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { cuentaDe, registrarEvento, registrarSeguridad } from "../../lib/registro.js";
import { registrarActividad } from "./actividad.js";
import { EstadoSucursal, EstadoTransportista, EstadoUsuario, estadoEfectivo } from "../estados.js";
import { rolDeTipo, type Rol } from "./roles.js";
import { dispositivoValido, enviarCodigo, recordarDispositivo } from "./dos-pasos.service.js";
import { loginCorrecto, reservarIntento } from "./fallosLogin.js";
import { datosUsuario, type UsuarioRef } from "./usuarios.js";
import { firmarDesafio, firmarToken, type UsuarioSesion } from "./sesion.js";

export type DatosUsuario = { nombreUsuario: string; telefono?: string | undefined; email: string; password: string };
export type DatosEmpresa = DatosUsuario & {
  razonSocial: string;
  nombreComercial?: string | undefined;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  sucursal: { nombre: string; provincia: string; municipio?: string | undefined; direccion: string; lat?: number | undefined; lng?: number | undefined };
};
export type DatosTransportista = DatosUsuario & {
  razonSocial: string;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  provincia: string;
  direccion: string;
};
/** El token viaja en una cookie HttpOnly (auth.routes.ts), nunca en el JSON. */
export type Resultado = { token: string; rol: Rol };
type Encontrado = { correo: string; clave: string; estado: string; dosPasos: boolean; sesion: UsuarioSesion };

export const COSTO_BCRYPT = 10;
// Hash real (60 chars) para que un correo desconocido cueste lo mismo que uno conocido.
export const HASH_FALSO = bcrypt.hashSync("no-es-una-clave", COSTO_BCRYPT);
const credencialesInvalidas = () => new AppError(401, "Credenciales inválidas");

export const buscarPorEmail = (correo: string) => buscarCuenta({ correo });

async function buscarCuenta(where: { correo: string } | { usuario: string }): Promise<Encontrado | null> {
  const include = { tipoUsuario: true };
  const [c, t, a] = await Promise.all([
    prisma.usuarioCliente.findUnique({ where, include: { ...include, empresa: { select: { estado: true } } } }),
    prisma.usuarioTransportista.findUnique({ where, include: { ...include, transportista: { select: { estado: true } } } }),
    prisma.usuarioAdmin.findUnique({ where, include }),
  ]);
  const nulos = { clienteId: null, sucursalId: null, transportistaId: null, conductorId: null };
  if (c) {
    const sesion = { ...nulos, id: c.id, tabla: "cliente" as const, rol: rolDeTipo(c.tipoUsuario.nombre), version: c.versionSesion, clienteId: c.empresaId, sucursalId: c.sucursalId };
    return { correo: c.correo, clave: c.clave, estado: estadoEfectivo(c, c.empresa), dosPasos: c.dosPasos, sesion };
  }
  if (t) {
    const sesion = { ...nulos, id: t.id, tabla: "transportista" as const, rol: rolDeTipo(t.tipoUsuario.nombre), version: t.versionSesion, transportistaId: t.transportistaId, conductorId: t.conductorId };
    return { correo: t.correo, clave: t.clave, estado: estadoEfectivo(t, t.transportista), dosPasos: t.dosPasos, sesion };
  }
  if (a) return { correo: a.correo, clave: a.clave, estado: a.estado, dosPasos: a.dosPasos, sesion: { ...nulos, id: a.id, tabla: "admin", rol: rolDeTipo(a.tipoUsuario.nombre), version: a.versionSesion } };
  return null;
}

export type ResultadoLogin = Resultado | { requiereCodigo: true; desafio: string };

// `cuenta` es la clave del tope de intentos: la misma entrando con el correo o con el usuario.
async function cuentaDeLogin(identificador: string): Promise<{ u: Encontrado | null; cuenta: string }> {
  const u = await buscarCuenta(identificador.includes("@") ? { correo: identificador } : { usuario: identificador });
  return { u, cuenta: u?.correo ?? identificador };
}

function loginFallido(u: Encontrado | null, agente: string | undefined): AppError {
  registrarSeguridad("login_fallido", { cuenta: cuentaDe(u?.sesion) });
  // Solo si la cuenta existe (es el dueño quien la ve), y sin esperar: el tiempo de respuesta no debe delatar que existe.
  if (u) void registrarActividad(u.sesion, "LOGIN_FALLIDO", agente);
  return credencialesInvalidas();
}

// Firma la sesión y lo deja en el log: entrar y registrarse son eventos que se auditan.
function abrirSesion(sesion: UsuarioSesion, evento: "sesion_iniciada" | "cuenta_registrada"): Resultado {
  registrarEvento(evento, { cuenta: cuentaDe(sesion), rol: sesion.rol });
  return { token: firmarToken(sesion), rol: sesion.rol };
}

type Equipo = { dispositivo?: string; agente?: string };

// El LOGIN correcto lo registra la ruta (también tras el código de 2FA); el fallido, aquí, que es donde se sabe de quién es la cuenta.
export async function iniciarSesion(identificador: string, password: string, { dispositivo, agente }: Equipo): Promise<ResultadoLogin> {
  const { u, cuenta } = await cuentaDeLogin(identificador);
  await reservarIntento(cuenta);
  // Siempre se compara el hash (aunque no exista el usuario) para no revelar si la cuenta existe por el tiempo de respuesta.
  const ok = await bcrypt.compare(password, u?.clave ?? HASH_FALSO);
  if (ok) await loginCorrecto(cuenta);
  if (!u || !ok || u.estado !== EstadoUsuario.ACTIVO) throw loginFallido(u, agente);
  if (u.dosPasos && !(dispositivo && (await dispositivoValido(u.sesion, dispositivo)))) {
    await enviarCodigo(u.sesion);
    return { requiereCodigo: true, desafio: firmarDesafio(u.sesion) };
  }
  return abrirSesion(u.sesion, "sesion_iniciada");
}

// Tras acertar el código: sesión completa del usuario (y dispositivo recordado si lo pidió).
export async function completarLogin(ref: UsuarioRef, recordar: boolean): Promise<Resultado & { dispositivo?: string }> {
  const { correo } = await datosUsuario(ref);
  const u = await buscarPorEmail(correo);
  if (!u || u.estado !== EstadoUsuario.ACTIVO) throw credencialesInvalidas();
  const dispositivo = recordar ? await recordarDispositivo(ref) : undefined;
  return { ...abrirSesion(u.sesion, "sesion_iniciada"), ...(dispositivo ? { dispositivo } : {}) };
}

export async function verificarEmailLibre(email: string): Promise<void> {
  if (await buscarPorEmail(email)) throw new AppError(409, "El email ya está registrado");
}

// Convierte las violaciones de unicidad (carreras entre el chequeo y el insert) en 409.
export function mapearUnico(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const campo = JSON.stringify(e.meta?.target ?? "");
    if (campo.includes("rnc")) throw new AppError(409, "El RNC ya está registrado");
    throw new AppError(409, campo.includes("cedula") ? "La cédula ya está registrada" : "El email ya está registrado");
  }
  throw e;
}

export const baseUsuario = async (d: DatosUsuario) => ({
  nombre: d.nombreUsuario,
  correo: d.email,
  usuario: d.email,
  telefono: d.telefono ?? null,
  clave: await bcrypt.hash(d.password, COSTO_BCRYPT),
  estado: "ACTIVO",
});

export async function registrarEmpresa(d: DatosEmpresa): Promise<Resultado> {
  await verificarEmailLibre(d.email);
  const usuario = await baseUsuario(d);
  try {
    const u = await prisma.$transaction(async (tx) => {
      const empresa = await tx.empresa.create({
        data: { nombre: d.razonSocial, nombreComercial: d.nombreComercial ?? null, rnc: d.rnc, contacto: d.contacto, correo: d.correoEmpresa },
      });
      const { nombre, provincia, municipio, direccion, lat, lng } = d.sucursal;
      const sucursal = await tx.sucursal.create({
        data: { empresaId: empresa.id, nombre, provincia, municipio: municipio ?? null, direccion, lat: lat ?? null, lng: lng ?? null, esPrincipal: true, estado: EstadoSucursal.ACTIVA },
      });
      const tipo = await tx.tipoUsuario.findUniqueOrThrow({ where: { nombre: "Cliente Administrador" } });
      return tx.usuarioCliente.create({ data: { ...usuario, empresaId: empresa.id, sucursalId: sucursal.id, tipoUsuarioId: tipo.id } });
    });
    const sesion = { id: u.id, tabla: "cliente" as const, rol: "ADMIN_CLIENTE" as const, version: u.versionSesion, clienteId: u.empresaId, sucursalId: u.sucursalId, transportistaId: null, conductorId: null };
    return abrirSesion(sesion, "cuenta_registrada");
  } catch (e) {
    return mapearUnico(e);
  }
}

export async function registrarTransportista(d: DatosTransportista): Promise<Resultado> {
  await verificarEmailLibre(d.email);
  const usuario = await baseUsuario(d);
  try {
    const u = await prisma.usuarioTransportista.create({
      data: {
        ...usuario,
        tipoUsuario: { connect: { nombre: "Transportista Admin" } },
        transportista: {
          create: { nombre: d.razonSocial, rnc: d.rnc, contacto: d.contacto, correo: d.correoEmpresa, provincia: d.provincia, direccion: d.direccion, estado: EstadoTransportista.PENDIENTE },
        },
      },
    });
    const sesion = { id: u.id, tabla: "transportista" as const, rol: "ADMIN_TRANSPORTISTA" as const, version: u.versionSesion, clienteId: null, sucursalId: null, transportistaId: u.transportistaId, conductorId: null };
    return abrirSesion(sesion, "cuenta_registrada");
  } catch (e) {
    return mapearUnico(e);
  }
}
