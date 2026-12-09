import { prisma } from "../../db.js";
import { config } from "../../config.js";
import { AppError } from "../../http/errores.js";
import { enviarCorreo } from "../../lib/correo.js";
import { EstadoTransportista } from "../estados.js";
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

async function avisar(id: number, estado: Revision): Promise<void> {
  const contenido = correoDe(estado);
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
  await avisar(id, estado);
}
