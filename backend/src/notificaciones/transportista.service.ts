import { prisma } from "../db.js";
import { enviarCorreo } from "../lib/correo.js";
import { registrarError } from "../lib/registro.js";
import { mensajeDe } from "./notificaciones.service.js";

// Avisos al transportista y al conductor (no a los clientes): por correo. Nunca lanzan: la operación que los dispara ya ocurrió.
export type TipoAviso = "RUTA_ATRASADA";
export type Aviso = { tipo: TipoAviso; asunto: string; texto: string; rutaId?: number };

/** El correo del transportista y los de sus Transportista Admin, sin repetir. */
export async function destinatarios(transportistaId: number): Promise<string[]> {
  const t = await prisma.transportista.findUniqueOrThrow({
    where: { id: transportistaId },
    select: { correo: true, usuarios: { where: { tipoUsuario: { nombre: "Transportista Admin" } }, select: { correo: true } } },
  });
  return [...new Set([t.correo, ...t.usuarios.map((u) => u.correo)].filter((c): c is string => !!c))];
}

async function enviarA(para: string[], aviso: Aviso): Promise<void> {
  for (const correo of para) {
    await enviarCorreo({ para: correo, asunto: aviso.asunto, texto: aviso.texto })
      .catch((e: unknown) => registrarError(`No se pudo enviar el aviso ${aviso.tipo}:`, mensajeDe(e)));
  }
}

export async function avisarTransportista(transportistaId: number, aviso: Aviso): Promise<void> {
  try {
    await enviarA(await destinatarios(transportistaId), aviso);
  } catch (e) {
    registrarError(`No se pudo avisar ${aviso.tipo} al transportista ${transportistaId}:`, mensajeDe(e));
  }
}

export async function avisarConductor(conductorId: number, aviso: Aviso): Promise<void> {
  try {
    const u = await prisma.usuarioTransportista.findFirst({ where: { conductorId }, select: { correo: true } });
    await enviarA(u?.correo ? [u.correo] : [], aviso);
  } catch (e) {
    registrarError(`No se pudo avisar ${aviso.tipo} al conductor ${conductorId}:`, mensajeDe(e));
  }
}
