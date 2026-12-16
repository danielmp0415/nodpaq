import { prisma } from "../../db.js";
import { config } from "../../config.js";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { EstadoRuta, EstadoTransportista, EstadoUsuario } from "../estados.js";
import { rolDeTipo } from "../auth/roles.js";
import { serializar } from "../../lib/serializar.js";
import { registrarError } from "../../lib/registro.js";

export type Revision = typeof EstadoTransportista.APROBADO | typeof EstadoTransportista.RECHAZADO;

export async function listarTransportistas(estado?: EstadoTransportista) {
  const filas = await prisma.transportista.findMany({
    where: estado ? { estado } : {},
    orderBy: [{ creadoEn: "asc" }, { id: "asc" }],
    include: { _count: { select: { camiones: true } } },
  });
  return filas.map((t) => ({
    id: t.id,
    razonSocial: t.nombre,
    rnc: t.rnc,
    contacto: t.contacto,
    correo: t.correo,
    provincia: t.provincia,
    direccion: t.direccion,
    estado: t.estado,
    camiones: t._count.camiones,
    calificacion: t.calificacion?.toNumber() ?? null,
    creadoEn: t.creadoEn.toISOString(),
  }));
}

const correoDe = (estado: Revision) =>
  estado === EstadoTransportista.APROBADO
    ? { asunto: "Tu cuenta de transportista fue aprobada", texto: "Ya puedes recibir rutas: tus camiones entran a la consolidación de pedidos." }
    : { asunto: "Tu cuenta de transportista no fue aprobada", texto: `Revisamos tu solicitud y no pudimos aprobarla. Para más información escribe a ${config.smtp.from}.` };

async function destinatarios(id: number): Promise<string[]> {
  const t = await prisma.transportista.findUniqueOrThrow({
    where: { id },
    select: { correo: true, usuarios: { where: { tipoUsuario: { nombre: "Transportista Admin" } }, select: { correo: true } } },
  });
  return [...new Set([t.correo, ...t.usuarios.map((u) => u.correo)].filter((c): c is string => !!c))];
}

async function avisar(id: number, contenido: { asunto: string; texto: string }): Promise<void> {
  for (const para of await destinatarios(id)) {
    try {
      await enviarCorreo({ para, ...contenido });
    } catch (e) {
      registrarError(`No se pudo avisar de la revisión del transportista ${id}:`, e instanceof Error ? e.message : e);
    }
  }
}

export async function revisarTransportista(id: number, estado: Revision): Promise<void> {
  const { count } = await prisma.transportista.updateMany({ where: { id, estado: EstadoTransportista.PENDIENTE }, data: { estado } });
  if (count === 0) {
    const existe = await prisma.transportista.count({ where: { id } });
    throw existe ? new AppError(409, "El transportista ya fue revisado") : new AppError(404, "Transportista no encontrado");
  }
  await avisar(id, correoDe(estado));
}

const SIN_COMPLETAR = [EstadoRuta.ABIERTA, EstadoRuta.PROGRAMADA, EstadoRuta.EN_CURSO];

const correoSuspension = (suspender: boolean) => suspender
  ? { asunto: "Tu cuenta de transportista fue suspendida", texto: `Tus camiones no recibirán rutas y tus usuarios no podrán entrar. Las liquidaciones pendientes se te siguen pagando. Para más información escribe a ${config.smtp.from}.` }
  : { asunto: "Tu cuenta de transportista fue reactivada", texto: "Ya puedes volver a entrar y tus camiones vuelven a recibir rutas." };

/** Por la cola de las consolidaciones: así no se le asigna una ruta entre la comprobación y el cambio. */
async function cambiarSuspension(id: number, suspender: boolean): Promise<void> {
  const [desde, hasta] = suspender ? [EstadoTransportista.APROBADO, EstadoTransportista.SUSPENDIDO] : [EstadoTransportista.SUSPENDIDO, EstadoTransportista.APROBADO];
  const t = await prisma.transportista.findUnique({ where: { id }, select: { estado: true } });
  if (!t) throw new AppError(404, "Transportista no encontrado");
  if (t.estado !== desde) throw new AppError(409, suspender ? "Solo se suspende un transportista aprobado" : "El transportista no está suspendido");
  // Con rutas por hacer, sus conductores no podrían entregarlas: primero se completan o se reasignan.
  if (suspender && (await prisma.ruta.count({ where: { estado: { in: SIN_COMPLETAR }, camion: { transportistaId: id } } })) > 0) {
    throw new AppError(409, "Tiene rutas sin completar; espera a que terminen o reasígnalas antes de suspenderlo");
  }
  await prisma.transportista.update({ where: { id }, data: { estado: hasta } });
}

/** AP: suspende (sin rutas nuevas y sin acceso de sus usuarios) o reactiva a un transportista, y le avisa por correo. */
/** Plataforma: los usuarios del transportista (su administrador y sus conductores), solo para verlos. */
export async function usuariosDeTransportista(transportistaId: number) {
  if (!(await prisma.transportista.findUnique({ where: { id: transportistaId }, select: { id: true } }))) throw new AppError(404, "Transportista no encontrado");
  const filas = await prisma.usuarioTransportista.findMany({
    where: { transportistaId }, orderBy: { id: "asc" },
    select: { id: true, nombre: true, correo: true, telefono: true, estado: true, tipoUsuario: { select: { nombre: true } } },
  });
  return filas.map((u) => ({
    id: u.id, nombre: u.nombre, email: u.correo, telefono: u.telefono, rol: rolDeTipo(u.tipoUsuario.nombre), activo: u.estado === EstadoUsuario.ACTIVO, bloqueado: u.estado === EstadoUsuario.BLOQUEADO,
  }));
}

/** AP: bloquea o activa un usuario de transportista. Bloqueado, su transportista no puede reactivarlo; al bloquearlo se
 *  invalidan sus sesiones. Un conductor con rutas sin completar no se bloquea: quedarían sin quien las haga. */
export async function activarUsuarioDeTransportista({ transportistaId, id }: { transportistaId: number; id: number }, activo: boolean): Promise<void> {
  const u = await prisma.usuarioTransportista.findFirst({ where: { id, transportistaId }, select: { conductorId: true } });
  if (!u) throw new AppError(404, "Usuario no encontrado");
  if (!activo && u.conductorId !== null && (await prisma.ruta.count({ where: { conductorId: u.conductorId, estado: { in: SIN_COMPLETAR } } })) > 0) {
    throw new AppError(409, "Tiene rutas sin completar; el transportista debe reasignarlas antes de bloquearlo");
  }
  const data = activo ? { estado: EstadoUsuario.ACTIVO } : { estado: EstadoUsuario.BLOQUEADO, versionSesion: { increment: 1 } };
  await prisma.usuarioTransportista.update({ where: { id }, data });
}

export async function suspenderTransportista(id: number, suspender: boolean): Promise<void> {
  await serializar(() => cambiarSuspension(id, suspender));
  await avisar(id, correoSuspension(suspender));
}
