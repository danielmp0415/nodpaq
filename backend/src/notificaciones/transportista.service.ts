import type { Ruta } from "@prisma/client";
import { prisma } from "../db.js";
import { camionesPorPlaca } from "../core/camiones/camiones.service.js";
import { enviarCorreo } from "../lib/correo.js";
import { registrarError } from "../lib/registro.js";
import { mensajeDe } from "./notificaciones.service.js";

// Avisos al transportista y al conductor (no a los clientes): a la campana y, con avisar*, también por correo.
// Nunca lanzan: la operación que los dispara ya ocurrió. Al conductor nunca se le mandan montos.
export type TipoAviso = "RUTA_ASIGNADA" | "RUTA_QUITADA" | "RUTA_ATRASADA" | "PEDIDO_CANCELADO" | "INCIDENCIA" | "LIQUIDACION" | "RECHAZO" | "RECLAMO";
export type Aviso = { tipo: TipoAviso; asunto: string; texto: string; rutaId?: number };
export type Para = { transportistaId: number } | { conductorId: number };

type DeRuta = Pick<Ruta, "id" | "camionPlaca" | "conductorId">;

/** Campana del transportista dueño del camión y, salvo `alConductor` false, del conductor de la ruta. */
export async function dejarAvisoDeRuta(ruta: DeRuta, a: Pick<Aviso, "tipo" | "asunto">, alConductor = true): Promise<void> {
  try {
    const camion = (await camionesPorPlaca([ruta.camionPlaca])).get(ruta.camionPlaca);
    if (camion) await dejarAviso({ transportistaId: camion.transportistaId }, { ...a, rutaId: ruta.id });
    if (alConductor) await dejarAviso({ conductorId: ruta.conductorId }, { ...a, rutaId: ruta.id });
  } catch (e) {
    registrarError(`No se pudo dejar el aviso ${a.tipo}:`, mensajeDe(e));
  }
}

/** Con transportistaId, todos sus Transportista Admin; con conductorId, su usuario. */
async function usuariosDe(para: Para): Promise<number[]> {
  const where = "conductorId" in para
    ? { conductorId: para.conductorId }
    : { transportistaId: para.transportistaId, tipoUsuario: { nombre: "Transportista Admin" } };
  return (await prisma.usuarioTransportista.findMany({ where, select: { id: true } })).map((u) => u.id);
}

/** Solo campana: una fila por usuario. */
export async function dejarAviso(para: Para, a: Pick<Aviso, "tipo" | "asunto" | "rutaId">, ahora = new Date()): Promise<void> {
  try {
    const usuarios = await usuariosDe(para);
    const fila = { tipo: a.tipo, mensaje: a.asunto.slice(0, 255), rutaId: a.rutaId ?? null, fecha: ahora };
    await prisma.avisoTransportista.createMany({ data: usuarios.map((usuarioId) => ({ ...fila, usuarioId })) });
  } catch (e) {
    registrarError(`No se pudo dejar el aviso ${a.tipo}:`, mensajeDe(e));
  }
}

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
  await dejarAviso({ transportistaId }, aviso);
  try {
    await enviarA(await destinatarios(transportistaId), aviso);
  } catch (e) {
    registrarError(`No se pudo avisar ${aviso.tipo} al transportista ${transportistaId}:`, mensajeDe(e));
  }
}

export async function avisarConductor(conductorId: number, aviso: Aviso): Promise<void> {
  await dejarAviso({ conductorId }, aviso);
  try {
    const u = await prisma.usuarioTransportista.findFirst({ where: { conductorId }, select: { correo: true } });
    await enviarA(u?.correo ? [u.correo] : [], aviso);
  } catch (e) {
    registrarError(`No se pudo avisar ${aviso.tipo} al conductor ${conductorId}:`, mensajeDe(e));
  }
}
