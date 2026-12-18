import type { Incidencia, ParadaRuta, Prisma, Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { camionesDisponibles, camionesPorPlaca, type CamionDisponible, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { EstadoIncidencia, EstadoPedido, EstadoRuta, TERMINADOS } from "../core/estados.js";
import { contactosDePedidos, correosDeCreadores, datosRuteo, pedidosDeRuta, rutasDePedidos, type DatosRuteoPedido } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";
import { enviarCorreo } from "../lib/correo.js";
import { serializar } from "../lib/serializar.js";
import { horaLocal, mensajeDe, pad4, registrarNotificacion } from "../notificaciones/notificaciones.service.js";
import { medir } from "./consolidacion.service.js";
import { simularHorario, ventanasDe } from "./horario.js";
import { obtenerIncidencia, type IncidenciaDTO } from "./incidencias.service.js";
import { tipoParada, type Parada } from "./insercion.js";
import { olvidarPosicion } from "./seguimiento.js";
import { registrarError } from "../lib/registro.js";
import { fechaLocal } from "../lib/fechas.js";
import { avisarConductor, avisarTransportista, type Aviso } from "../notificaciones/transportista.service.js";

const REASIGNABLES: string[] = [EstadoRuta.PROGRAMADA, EstadoRuta.EN_CURSO];

type PedidoRuta = DatosRuteoPedido & { estado: EstadoPedido };
type RutaIncidencia = { incidencia: Incidencia; ruta: Ruta; pedidos: PedidoRuta[]; sinEntregar: PedidoRuta[] };

async function rutaReasignable(incidencia: Incidencia): Promise<Ruta> {
  const { pedidoId } = incidencia;
  const rutaId = pedidoId === null ? undefined : (await rutasDePedidos([pedidoId])).get(pedidoId);
  const ruta = rutaId === undefined ? null : await prisma.ruta.findUnique({ where: { id: rutaId } });
  if (!ruta || !REASIGNABLES.includes(ruta.estado)) throw new AppError(409, "La ruta no admite reasignación");
  return ruta;
}

/** La incidencia, su ruta y los pedidos de la ruta. `abierta`: exige que la incidencia siga ABIERTA. */
async function cargar(id: number, abierta = false): Promise<RutaIncidencia> {
  const incidencia = await prisma.incidencia.findUnique({ where: { id } });
  if (!incidencia) throw new AppError(404, "Incidencia no encontrada");
  if (abierta && incidencia.estado !== EstadoIncidencia.ABIERTA) throw new AppError(409, "La incidencia ya fue reasignada o resuelta");
  const ruta = await rutaReasignable(incidencia);
  const ids = await pedidosDeRuta(ruta.id);
  const [datos, contactos] = await Promise.all([datosRuteo(ids), contactosDePedidos(ids)]);
  const pedidos = datos.map((p) => ({ ...p, estado: contactos.get(p.id)?.estado ?? EstadoPedido.ENTREGADO }));
  return { incidencia, ruta, pedidos, sinEntregar: pedidos.filter((p) => !TERMINADOS.includes(p.estado)) };
}

/** Candidatos con capacidad solo para lo que falta entregar. */
function opciones({ ruta, sinEntregar }: RutaIncidencia): Promise<CamionDisponible[]> {
  const carga = {
    pesoKg: sinEntregar.reduce((a, p) => a + p.pesoKg, 0),
    volumenM3: sinEntregar.reduce((a, p) => a + p.volumenM3, 0),
  };
  return camionesDisponibles({ carga, excluirPlacas: [ruta.camionPlaca], fecha: ruta.fechaSalida });
}

export async function camionesParaReasignar(id: number) {
  return (await opciones(await cargar(id))).map(({ camion, transportista, conductor }) => ({
    placa: camion.placa, transportista, capacidadPesoKg: camion.capacidadPesoKg, capacidadVolumenM3: camion.capacidadVolumenM3, conductorLibre: conductor,
  }));
}

export type HorarioPendiente = { pendientes: Parada[]; horas: Date[]; llegada: Date };
const aParada = (p: ParadaRuta): Parada => ({ pedidoId: p.pedidoId, tipo: tipoParada(p.tipo) });

/** RF-05.4 desde la última parada hecha (o la primera pendiente) a la hora `salida`; las hechas no cambian. */
export async function nuevoHorario(pedidos: DatosRuteoPedido[], salida: Date): Promise<HorarioPendiente> {
  const paradas = await prisma.paradaRuta.findMany({ where: { pedidoId: { in: pedidos.map((p) => p.id) } }, orderBy: { orden: "asc" } });
  const previa = paradas.filter((p) => p.horaReal !== null).at(-1);
  const pendientes = paradas.filter((p) => p.horaReal === null).map(aParada);
  const secuencia = previa ? [aParada(previa), ...pendientes] : pendientes;
  // Sin fin de jornada: la ruta ya salió y no se puede descartar; el camión sí espera la ventana de cada recogida.
  const { horas, llegada } = simularHorario(secuencia, { minutos: (await medir(pedidos)).minutos, salida, ventanas: ventanasDe(pedidos) });
  return { pendientes, horas: previa ? horas.slice(1) : horas, llegada };
}

/** Nueva hora estimada de cada parada pendiente. */
export async function guardarHoras(tx: Prisma.TransactionClient, horario: HorarioPendiente): Promise<void> {
  for (const [i, p] of horario.pendientes.entries()) {
    await tx.paradaRuta.update({ where: { pedidoId_tipo: p }, data: { horaEstimada: horario.horas[i] } });
  }
}

type Cambio = { caso: RutaIncidencia; camion: CamionDisponible; horario: HorarioPendiente; adminId: number };

async function guardar(tx: Prisma.TransactionClient, { caso, camion, horario, adminId }: Cambio): Promise<void> {
  const notaResolucion = `Reasignada: camión ${caso.ruta.camionPlaca} → ${camion.camion.placa}`;
  const { count } = await tx.incidencia.updateMany({
    where: { id: caso.incidencia.id, estado: EstadoIncidencia.ABIERTA },
    data: { estado: EstadoIncidencia.EN_PROCESO, adminId, notaResolucion },
  });
  if (count !== 1) throw new AppError(409, "La incidencia ya fue reasignada o resuelta");
  // shortcut: el costo real del trasbordo no se registra (costoTotal no cambia); si hace falta, agregar costoTrasbordo a la ruta
  await tx.ruta.update({
    where: { id: caso.ruta.id },
    data: { camionPlaca: camion.camion.placa, conductorId: camion.conductor.id, llegadaEstimada: horario.llegada },
  });
  await guardarHoras(tx, horario);
  await olvidarPosicion(tx, caso.ruta.id); // era la del camión anterior
}

type AvisoPedido = { pedido: PedidoRuta; para: string; placa: string; hora: Date | undefined; ahora: Date };

async function avisarPedido({ pedido, para, placa, hora, ahora }: AvisoPedido): Promise<void> {
  const asunto = `Cambio de camión en tu pedido PED-${pad4(pedido.id)}`;
  const parada = pedido.estado === EstadoPedido.EN_TRANSITO ? "entrega" : "recogida";
  const texto = [`Tu pedido ahora va en el camión ${placa}.`, `Nueva hora estimada de ${parada}: ${hora ? horaLocal(hora) : "por confirmar"}`].join("\n");
  try {
    await enviarCorreo({ para, asunto, texto });
    await registrarNotificacion({ pedidoId: pedido.id, tipo: "CAMBIO_CAMION", mensaje: asunto, ahora });
  } catch (e) {
    registrarError(`No se pudo avisar el cambio de camión del pedido ${pedido.id}:`, mensajeDe(e));
  }
}

/** Tras el commit, a quien creó cada pedido sin entregar: la placa nueva y la hora de su próxima parada. Un fallo solo va al log. */
async function avisarCambio({ caso, camion, horario }: Omit<Cambio, "adminId">, ahora: Date): Promise<void> {
  const hora = new Map(horario.pendientes.map((p, i) => [`${p.pedidoId}:${p.tipo}`, horario.horas[i]]));
  try {
    const correos = await correosDeCreadores(caso.sinEntregar.map((p) => p.id));
    const para = new Map([...correos].flatMap(([correo, ids]) => ids.map((id): [number, string] => [id, correo])));
    for (const pedido of caso.sinEntregar) {
      const correo = para.get(pedido.id);
      if (!correo) continue;
      const tipo = pedido.estado === EstadoPedido.EN_TRANSITO ? "ENTREGA" : "RECOGIDA";
      await avisarPedido({ pedido, para: correo, placa: camion.camion.placa, hora: hora.get(`${pedido.id}:${tipo}`), ahora });
    }
  } catch (e) {
    registrarError(`No se pudo avisar el cambio de camión de la ruta ${caso.ruta.id}:`, mensajeDe(e));
  }
}

/** RF-05.8: toda reasignación avisa a los dos transportistas y a los dos conductores (correo y campana). Nunca lanza. */
async function avisarTransporte({ caso, camion }: Omit<Cambio, "adminId" | "horario">): Promise<void> {
  const codigo = `R-${pad4(caso.ruta.id)}`;
  const quitada: Aviso = { tipo: "RUTA_QUITADA", rutaId: caso.ruta.id, asunto: `La ruta ${codigo} pasó a otro camión`, texto: `La plataforma reasignó la ruta ${codigo} al camión ${camion.camion.placa}. Ya no está a tu cargo.` };
  const asignada: Aviso = {
    tipo: "RUTA_ASIGNADA", rutaId: caso.ruta.id, asunto: `Te asignaron la ruta ${codigo}`,
    texto: `La plataforma te asignó la ruta ${codigo} (camión ${camion.camion.placa}), que sale el ${fechaLocal(caso.ruta.fechaSalida)}.`,
  };
  const anterior = (await camionesPorPlaca([caso.ruta.camionPlaca]).catch(() => new Map<string, CamionRuteo>())).get(caso.ruta.camionPlaca);
  if (anterior) await avisarTransportista(anterior.transportistaId, quitada);
  await avisarConductor(caso.ruta.conductorId, quitada);
  await avisarTransportista(camion.camion.transportistaId, asignada);
  await avisarConductor(camion.conductor.id, asignada);
}

/** Pasa toda la ruta a otro camión (y a un conductor libre de su transportista); el precio de los pedidos no cambia (RF-04.2). */
export async function reasignar(u: UsuarioSesion, { id, placa }: { id: number; placa: string }, ahora = new Date()): Promise<IncidenciaDTO> {
  const cambio = await serializar(async () => {
    const caso = await cargar(id, true);
    const camion = (await opciones(caso)).find((o) => o.camion.placa === placa);
    if (!camion) throw new AppError(409, "El camión no tiene espacio o ya tiene ruta ese día");
    // No antes de la salida programada: una ruta que aún no sale conserva su día.
    const salida = new Date(Math.max(ahora.getTime() + config.ruteo.minutosTrasbordo * 60_000, caso.ruta.fechaSalida.getTime()));
    const horario = await nuevoHorario(caso.pedidos, salida);
    await prisma.$transaction((tx) => guardar(tx, { caso, camion, horario, adminId: u.id }));
    return { caso, camion, horario };
  });
  await avisarCambio(cambio, ahora);
  await avisarTransporte(cambio);
  return obtenerIncidencia(id);
}
