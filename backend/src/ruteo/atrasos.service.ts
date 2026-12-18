import type { Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { camionesPorPlaca } from "../core/camiones/camiones.service.js";
import { EstadoRuta } from "../core/estados.js";
import { datosRuteo, pedidosDeRuta } from "../core/pedidos/pedidos.consultas.js";
import { registrarError } from "../lib/registro.js";
import { avisarCreadores, horaLocal, mensajeDe, pad4 } from "../notificaciones/notificaciones.service.js";
import { avisarConductor, avisarTransportista, type Aviso } from "../notificaciones/transportista.service.js";
import { avisarAdmins } from "./incidencias.service.js";
import { guardarHoras, nuevoHorario, type HorarioPendiente } from "./reasignacion.service.js";

// RF-05.6: una ruta PROGRAMADA que sigue sin salir MINUTOS_ATRASO_RUTA después de su hora está atrasada. No se cancela sola.
const limite = (ahora: Date) => new Date(ahora.getTime() - config.ruteo.minutosAtrasoRuta * 60_000);
export const estaAtrasada = (r: Pick<Ruta, "estado" | "fechaSalida">, ahora = new Date()) =>
  r.estado === EstadoRuta.PROGRAMADA && r.fechaSalida <= limite(ahora);

async function avisarAtraso(r: Ruta, ahora: Date): Promise<void> {
  const codigo = `R-${pad4(r.id)}`;
  const aviso: Aviso = {
    tipo: "RUTA_ATRASADA", rutaId: r.id, asunto: `La ruta ${codigo} no ha salido`,
    texto: `La ruta ${codigo} debía salir a las ${horaLocal(r.fechaSalida)} y sigue sin iniciarse. Si no puede salir, repórtalo como incidencia.`,
  };
  try {
    const camion = (await camionesPorPlaca([r.camionPlaca])).get(r.camionPlaca);
    if (camion) await avisarTransportista(camion.transportistaId, aviso);
    await avisarConductor(r.conductorId, aviso);
    await avisarAdmins({ asunto: aviso.asunto, texto: aviso.texto });
    const correo = { asunto: "El camión de tu pedido no ha salido", texto: "Tu pedido viene con retraso: el camión aún no sale. Te avisaremos la hora nueva." };
    await avisarCreadores({ pedidoIds: await pedidosDeRuta(r.id), tipo: "RETRASO", correo, ahora });
  } catch (e) {
    registrarError(`No se pudo avisar el atraso de la ruta ${r.id}:`, mensajeDe(e));
  }
}

/** Avisa una sola vez por ruta atrasada (job de cada minuto). Devuelve cuántas avisó. */
export async function avisarRutasAtrasadas(ahora: Date): Promise<number> {
  const rutas = await prisma.ruta.findMany({ where: { estado: EstadoRuta.PROGRAMADA, avisoAtraso: null, fechaSalida: { lte: limite(ahora) } } });
  let avisadas = 0;
  for (const r of rutas) {
    const { count } = await prisma.ruta.updateMany({ where: { id: r.id, avisoAtraso: null }, data: { avisoAtraso: ahora } });
    if (count === 0) continue; // otro proceso ya la avisó
    avisadas++;
    await avisarAtraso(r, ahora);
  }
  return avisadas;
}

/** A cada cliente, la hora de su próxima parada: la recogida o, si su carga ya va a bordo, la entrega. */
async function avisarHorasNuevas({ pendientes, horas }: HorarioPendiente, ahora: Date): Promise<void> {
  const porRecoger = new Set(pendientes.filter((p) => p.tipo === "RECOGIDA").map((p) => p.pedidoId));
  for (const [i, p] of pendientes.entries()) {
    if (p.tipo !== "RECOGIDA" && porRecoger.has(p.pedidoId)) continue;
    const parada = p.tipo === "RECOGIDA" ? "recogida" : "entrega";
    const asunto = `Nueva hora de ${parada} de tu pedido PED-${pad4(p.pedidoId)}`;
    const correo = { asunto, texto: `El camión salió con retraso. Nueva hora estimada de ${parada}: ${horaLocal(horas[i])}.` };
    await avisarCreadores({ pedidoIds: [p.pedidoId], tipo: "RETRASO", correo, ahora });
  }
}

async function recalcular(rutaId: number, ahora: Date): Promise<void> {
  const ruta = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
  if (ruta.fechaSalida > limite(ahora)) return;
  const ids = await pedidosDeRuta(rutaId);
  const horario = await nuevoHorario(await datosRuteo(ids), ahora);
  await prisma.$transaction(async (tx) => {
    await guardarHoras(tx, horario);
    await tx.ruta.update({ where: { id: rutaId }, data: { llegadaEstimada: horario.llegada } });
  });
  await avisarHorasNuevas(horario, ahora);
}

/** Al arrancar una ruta atrasada (con el botón o con la primera recogida), las horas pendientes se recalculan desde `ahora` y
 * cada cliente recibe la suya. A tiempo no cambia nada. Nunca lanza: la ruta ya arrancó. */
export async function recuperarAtraso(rutaId: number, ahora: Date): Promise<void> {
  try {
    await recalcular(rutaId, ahora);
  } catch (e) {
    registrarError(`No se pudieron recalcular las horas de la ruta ${rutaId}:`, mensajeDe(e));
  }
}
