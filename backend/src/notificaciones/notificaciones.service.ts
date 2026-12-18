import { prisma } from "../db.js";
import { correosDeCreadores, pendientesDeNotificar, yaNotificado, type PedidoPorNotificar } from "../core/pedidos/pedidos.consultas.js";
import { enviarCorreo, type Correo } from "../lib/correo.js";
import { fechaLocal, parsearFecha } from "../lib/fechas.js";
import { config } from "../config.js";
import { nuevoTokenSeguimiento } from "../core/seguimiento/seguimiento-publico.js";
import { horasDeParadas, horasDeRecogida, planDeRuta } from "../ruteo/rutas.consultas.js";
import { registrarError } from "../lib/registro.js";

export type TipoNotificacion =
  | "RECORDATORIO_RECOGIDA" | "RECOGIDA" | "ENTREGA" | "NO_ENTREGADO" | "DEVUELTO" | "RETRASO" | "INCIDENCIA" | "CAMBIO_CAMION"
  | "CANCELACION" | "COBRO_RECHAZADO" | "RECLAMO_RESUELTO"; // estos tres solo van a la campana
type Registro = { pedidoId: number; tipo: TipoNotificacion; mensaje: string; ahora: Date };

const ZONA = "America/Santo_Domingo";
export const pad4 = (n: number) => String(n).padStart(4, "0");
export const horaLocal = (d: Date) => new Intl.DateTimeFormat("es-DO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA }).format(d);
// Los logs llevan ids y el mensaje del error, nunca correos (pueden venir en el error del SMTP como objeto).
export const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : e);

/** Deja constancia de un correo ya enviado (la usan también las notificaciones de las Tareas 13-15). */
export async function registrarNotificacion({ pedidoId, tipo, mensaje, ahora }: Registro): Promise<void> {
  await prisma.notificacion.create({ data: { pedidoId, tipo, mensaje: mensaje.slice(0, 255), enviadaEn: ahora } });
}

/** Aviso que solo va a la campana (sin correo). Un fallo solo se registra: la operación que lo dispara ya ocurrió. */
export async function avisarEnCampana(registro: Registro): Promise<void> {
  try {
    await registrarNotificacion(registro);
  } catch (e) {
    registrarError(`No se pudo dejar el aviso ${registro.tipo} del pedido ${registro.pedidoId}:`, mensajeDe(e));
  }
}

type DatosCorreo = { pedido: PedidoPorNotificar; hora: Date; paradas: number };

export function correoRecordatorio({ pedido, hora, paradas }: DatosCorreo): Omit<Correo, "para"> {
  const horaTexto = horaLocal(hora);
  const codigo = `PED-${pad4(pedido.id)}`;
  return {
    asunto: `Mañana recogemos tu pedido ${codigo} · hora estimada ${horaTexto}`,
    texto: [
      `Hola ${pedido.nombreEmpresa},`,
      "",
      `Hora estimada de recogida: ${horaTexto}`,
      `Fecha: ${hora.toLocaleDateString("es-DO", { dateStyle: "full", timeZone: ZONA })}`,
      `Pedido: ${codigo}`,
      `Dirección de recogida: ${pedido.origenDireccion}`,
      `Ruta: R-${pad4(pedido.rutaId)} · ${paradas} paradas`,
      "",
      `Código de entrega: ${pedido.codigoEntrega}`,
      "Entrégale este código a quien reciba la mercancía; el conductor lo pedirá al entregar.",
      "",
      "La hora es estimada y se calculó al cerrar la ruta.",
    ].join("\n"),
  };
}

type DatosDestinatario = { pedido: PedidoPorNotificar; entrega: Date | null; enlace: string };

export function correoDestinatario({ pedido, entrega, enlace }: DatosDestinatario): Omit<Correo, "para"> {
  const codigo = `PED-${pad4(pedido.id)}`;
  const cuando = entrega ? `Hora estimada de entrega: ${horaLocal(entrega)}` : "Te avisaremos la hora de entrega.";
  return {
    asunto: `${pedido.nombreEmpresa} te envía el pedido ${codigo}`,
    texto: [
      `Hola ${pedido.destinatario?.nombre ?? ""},`,
      "",
      `${pedido.nombreEmpresa} te envía una carga que recogemos mañana.`,
      cuando,
      `Pedido: ${codigo}`,
      "",
      `Código de entrega: ${pedido.codigoEntrega}`,
      "Dáselo al conductor cuando te entregue la mercancía.",
      "",
      `Sigue tu pedido aquí: ${enlace}`,
      "El enlace vence 24 horas después de la entrega.",
    ].join("\n"),
  };
}

/** Si quien recibe dejó su correo, le llega el código de entrega y su enlace de seguimiento. Un fallo solo se registra. */
async function avisarDestinatario(pedido: PedidoPorNotificar, entrega: Date | null): Promise<void> {
  if (!pedido.destinatario) return;
  try {
    const token = await nuevoTokenSeguimiento(pedido.id, pedido.destinatario.correo);
    if (!token) return; // cambió quién recibe: el aviso es del nuevo, no de este
    const enlace = `${config.frontendUrl}/seguimiento/${token}`;
    await enviarCorreo({ para: pedido.destinatario.correo, ...correoDestinatario({ pedido, entrega, enlace }) });
  } catch (e) {
    registrarError(`No se pudo avisar al destinatario del pedido ${pedido.id}:`, mensajeDe(e));
  }
}

/** Tras cambiar quién recibe: si el aviso ya había salido, el nuevo destinatario recibe el suyo (con enlace nuevo). */
export async function reavisarDestinatario(pedidoId: number): Promise<void> {
  const pedido = await yaNotificado(pedidoId);
  if (!pedido) return;
  const entrega = (await horasDeParadas([pedidoId], "ENTREGA")).get(pedidoId)?.estimada ?? null;
  await avisarDestinatario(pedido, entrega);
}

/** Fecha (@db.Date) del día siguiente al local de `ahora`. */
function mananaDe(ahora: Date): Date {
  const d = new Date(ahora);
  d.setDate(d.getDate() + 1);
  return parsearFecha(fechaLocal(d));
}

type Envio = Omit<DatosCorreo, "hora"> & { hora: Date | null | undefined; entrega: Date | null };

async function notificar({ pedido, hora, paradas, entrega }: Envio, ahora: Date): Promise<void> {
  if (!hora) throw new Error(`El pedido ${pedido.id} no tiene hora de recogida estimada`);
  const { asunto, texto } = correoRecordatorio({ pedido, hora, paradas });
  await enviarCorreo({ para: pedido.emailCreador, asunto, texto });
  await registrarNotificacion({ pedidoId: pedido.id, tipo: "RECORDATORIO_RECOGIDA", mensaje: asunto, ahora });
  await avisarDestinatario(pedido, entrega);
}

/** Recordatorio de recogida (RF-06.1) a quien creó cada pedido que se recoge mañana. Un fallo no frena a los demás. */
export async function enviarNotificacionesPendientes(ahora: Date): Promise<{ enviadas: number; fallidas: number }> {
  const pedidos = await pendientesDeNotificar(mananaDe(ahora));
  const ids = pedidos.map((p) => p.id);
  const [horas, entregas] = await Promise.all([horasDeRecogida(ids), horasDeParadas(ids, "ENTREGA")]);
  const paradasPorRuta = new Map<number, number>();
  let enviadas = 0;
  let fallidas = 0;
  for (const pedido of pedidos) {
    try {
      if (!paradasPorRuta.has(pedido.rutaId)) paradasPorRuta.set(pedido.rutaId, (await planDeRuta(pedido.rutaId)).paradas.length);
      const entrega = entregas.get(pedido.id)?.estimada ?? null;
      await notificar({ pedido, hora: horas.get(pedido.id)?.estimada, paradas: paradasPorRuta.get(pedido.rutaId)!, entrega }, ahora);
      enviadas++;
    } catch (error) {
      registrarError(`No se pudo notificar el pedido ${pedido.id}:`, error);
      fallidas++;
    }
  }
  return { enviadas, fallidas };
}

type AvisoCreadores = { pedidoIds: number[]; tipo: TipoNotificacion; correo: Omit<Correo, "para">; ahora: Date };

async function enviarYRegistrar(para: string, ids: number[], { tipo, correo, ahora }: Omit<AvisoCreadores, "pedidoIds">): Promise<void> {
  try {
    await enviarCorreo({ ...correo, para });
    for (const pedidoId of ids) await registrarNotificacion({ pedidoId, tipo, mensaje: correo.asunto, ahora });
  } catch (e) {
    registrarError(`No se pudo enviar el aviso ${tipo} de los pedidos ${ids.join(", ")}:`, mensajeDe(e));
  }
}

/** Un correo por cada persona que creó alguno de los pedidos, y su registro por pedido. Se llama tras el commit: un fallo solo se registra en el log. */
export async function avisarCreadores({ pedidoIds, ...aviso }: AvisoCreadores): Promise<void> {
  try {
    for (const [para, ids] of await correosDeCreadores(pedidoIds)) await enviarYRegistrar(para, ids, aviso);
  } catch (e) {
    registrarError(`No se pudo enviar el aviso ${aviso.tipo} de los pedidos ${pedidoIds.join(", ")}:`, mensajeDe(e));
  }
}
