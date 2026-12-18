import { timingSafeEqual } from "node:crypto";
import type { Prisma, Ruta } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { sinNulo } from "../../http/validacion.js";
import { borrarImagen, guardarImagen, rutaImagen, type Imagen } from "../../lib/archivos.js";
import { codigoEntrega } from "../../lib/codigoEntrega.js";
import type { Adjunto } from "../../lib/correo.js";
import { registrarError } from "../../lib/registro.js";
import { avisarCreadores, horaLocal, pad4 } from "../../notificaciones/notificaciones.service.js";
import { cobrarYLiquidarRuta } from "../../pagos/liquidaciones.service.js";
import { completarParada, rutaDePedidoVisible } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { rutasVisibles } from "../alcance.js";
import { EstadoPedido, EstadoRuta } from "../estados.js";
import { moneda } from "./factura.pdf.js";
import { facturaAdjunta } from "./pedidos.factura.js";
import { CATEGORIA_FOTO, obtenerPedidoVisible } from "./pedidos.service.js";

// Confirmaciones hechas sin señal: el teléfono manda la hora real del toque (ISO con zona).
export const hechaEn = z.iso.datetime({ offset: true }).optional();
export const esquemaRecogida = z.object({ hechaEn }).optional();
export const esquemaEntrega = z.object({
  hechaEn,
  codigo: z.string(),
  // sinNulo: con foto el cuerpo es multipart y no pasa por el control de express.json
  recibidoPor: z.string().trim().min(1).max(100).refine(sinNulo),
  bultosCompletos: z.union([z.boolean(), z.stringbool()]), // en multipart los campos llegan como texto
  nota: z.string().trim().max(255).refine(sinNulo).optional(),
});
export type DatosEntrega = Omit<z.infer<typeof esquemaEntrega>, "hechaEn"> & { pedidoId: number; foto?: Buffer };

const FUTURO_MAX_MS = 2 * 60_000; // relojes de teléfono algo adelantados
const PASADO_MAX_MS = 12 * 3600_000;
const horaInvalida = () => new AppError(400, "La hora de la confirmación no es válida");

/** La hora a registrar: la del teléfono si viene y está en margen; si no viene, la del servidor. */
export function horaConfirmacion(hecha: string | undefined, ahora = new Date()): Date {
  if (hecha === undefined) return ahora;
  const t = new Date(hecha);
  if (t.getTime() > ahora.getTime() + FUTURO_MAX_MS || t.getTime() < ahora.getTime() - PASADO_MAX_MS) throw horaInvalida();
  return t;
}

// shortcut: contador en memoria (se pierde al reiniciar el servidor; si importa, guardarlo en BD); el bloqueo vence solo a los 15 min
const MAX_INTENTOS_CODIGO = 5;
const BLOQUEO_MS = 15 * 60_000;
const intentosFallidos = new Map<number, { n: number; desde: number }>();
export const reiniciarIntentosDeCodigo = () => intentosFallidos.clear();

/** La ruta del pedido si la maneja este conductor; si no, 404 como si el pedido no existiera. */
export async function rutaDelConductor(u: UsuarioSesion, pedidoId: number): Promise<Ruta> {
  const ruta = await rutaDePedidoVisible(pedidoId, rutasVisibles(u));
  if (!ruta) throw new AppError(404, "Pedido no encontrado");
  return ruta;
}

/** El conductor recoge el pedido: pasa a EN_TRANSITO y su parada de recogida queda hecha; luego se avisa al cliente. */
export async function confirmarRecogida(u: UsuarioSesion, pedidoId: number, ahora = new Date()): Promise<void> {
  const ruta = await rutaDelConductor(u, pedidoId);
  if (ruta.estado === EstadoRuta.ABIERTA) throw new AppError(409, "La ruta aún no está cerrada");
  const recogido = await prisma.$transaction(async (tx) => {
    const { count } = await tx.pedido.updateMany({ where: { id: pedidoId, estado: EstadoPedido.PROGRAMADO }, data: { estado: EstadoPedido.EN_TRANSITO } });
    if (count === 1) await completarParada(tx, { rutaId: ruta.id, pedidoId, tipo: "RECOGIDA" }, ahora);
    return count === 1;
  });
  if (!recogido) throw new AppError(409, "El pedido ya fue recogido");
  const { versionCodigo } = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId }, select: { versionCodigo: true } });
  const codigo = `PED-${pad4(pedidoId)}`;
  const texto = [
    `Tu pedido ${codigo} ya va en camino.`, "",
    `Código de entrega: ${codigoEntrega(pedidoId, versionCodigo)}`,
    "Entrégale este código a quien reciba la mercancía; el conductor lo pedirá al entregar.",
  ].join("\n");
  await avisarCreadores({ pedidoIds: [pedidoId], tipo: "RECOGIDA", correo: { asunto: `Recogimos tu pedido ${codigo}`, texto }, ahora });
}

const intentosVigentes = (pedidoId: number) => {
  const previo = intentosFallidos.get(pedidoId);
  return previo && Date.now() - previo.desde < BLOQUEO_MS ? previo : undefined;
};

function validarEntrega({ estado, versionCodigo }: { estado: string; versionCodigo: number }, d: DatosEntrega): void {
  if (estado !== EstadoPedido.EN_TRANSITO) throw new AppError(409, "El pedido no está en tránsito");
  const vigente = intentosVigentes(d.pedidoId);
  const fallidos = vigente?.n ?? 0;
  if (fallidos >= MAX_INTENTOS_CODIGO) throw new AppError(429, "Demasiados intentos con el código de entrega");
  const esperado = Buffer.from(codigoEntrega(d.pedidoId, versionCodigo));
  const dado = Buffer.from(d.codigo);
  if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) {
    intentosFallidos.set(d.pedidoId, { n: fallidos + 1, desde: vigente?.desde ?? Date.now() });
    throw new AppError(422, "Código de entrega incorrecto");
  }
}

type Guardado = { d: DatosEntrega; rutaId: number; foto: Imagen | null; ahora: Date };

/** Devuelve false si otra entrega se adelantó (el pedido ya no estaba EN_TRANSITO). */
async function guardarEntrega(tx: Prisma.TransactionClient, { d, rutaId, foto, ahora }: Guardado): Promise<boolean> {
  const { count } = await tx.pedido.updateMany({ where: { id: d.pedidoId, estado: EstadoPedido.EN_TRANSITO }, data: { estado: EstadoPedido.ENTREGADO } });
  if (count === 0) return false;
  const fotos = foto ? { create: { rutaArchivo: foto.nombre, tipo: CATEGORIA_FOTO, tamanoBytes: foto.tamanoBytes, subidaEn: ahora } } : undefined;
  await tx.entrega.create({
    data: { pedidoId: d.pedidoId, recibidoPor: d.recibidoPor, bultosCompletos: d.bultosCompletos, nota: d.nota || null, confirmadaEn: ahora, fotos },
  });
  await completarParada(tx, { rutaId, pedidoId: d.pedidoId, tipo: "ENTREGA" }, ahora);
  return true;
}

/** La entrega ya quedó: si la factura falla, el aviso sale sin ella y el cliente la ve en la app. */
async function facturaDeEntrega(pedidoId: number): Promise<{ lineas: string[]; adjuntos: Adjunto[] }> {
  try {
    const { factura, adjunto } = await facturaAdjunta(pedidoId);
    const lineas = ["", `Te adjuntamos la factura ${factura.numero} por ${moneda(factura.desglose.total)}.`, "El cobro a tu tarjeta se hace cuando el camión completa la ruta."];
    return { lineas, adjuntos: [adjunto] };
  } catch (e) {
    registrarError(`No se pudo adjuntar la factura del pedido ${pedidoId}:`, e);
    return { lineas: [], adjuntos: [] };
  }
}

async function avisarEntrega(d: DatosEntrega, foto: Imagen | null, ahora: Date): Promise<void> {
  const codigo = `PED-${pad4(d.pedidoId)}`;
  const factura = await facturaDeEntrega(d.pedidoId);
  const texto = [
    `Entregamos tu pedido ${codigo} a las ${horaLocal(ahora)}.`,
    `Recibió: ${d.recibidoPor}`,
    `Bultos: ${d.bultosCompletos ? "completos" : "incompletos: revisa con el transportista"}`,
    ...(d.nota ? [`Nota: ${d.nota}`] : []),
    ...factura.lineas,
  ].join("\n");
  const adjuntos = [...(foto ? [{ nombre: foto.nombre, ruta: rutaImagen(foto.nombre) }] : []), ...factura.adjuntos];
  await avisarCreadores({ pedidoIds: [d.pedidoId], tipo: "ENTREGA", correo: { asunto: `Tu pedido ${codigo} fue entregado`, texto, adjuntos }, ahora });
}

/** El conductor entrega con el código del cliente. La foto se guarda antes de la transacción y se borra si la entrega no queda. */
/** La entrega no puede ser antes de su recogida; hasta FUTURO_MAX_MS antes se toma como relojes desfasados (teléfono vs
 *  servidor) y queda a la hora de la recogida. */
export async function horaDeEntrega(pedidoId: number, hora: Date): Promise<Date> {
  const recogida = await prisma.paradaRuta.findUnique({ where: { pedidoId_tipo: { pedidoId, tipo: "RECOGIDA" } }, select: { horaReal: true } });
  const minima = recogida?.horaReal;
  if (!minima || hora >= minima) return hora;
  if (minima.getTime() - hora.getTime() > FUTURO_MAX_MS) throw horaInvalida();
  return minima;
}

export async function confirmarEntrega(u: UsuarioSesion, d: DatosEntrega, hora = new Date()): Promise<void> {
  const ruta = await rutaDelConductor(u, d.pedidoId);
  validarEntrega(await prisma.pedido.findUniqueOrThrow({ where: { id: d.pedidoId }, select: { estado: true, versionCodigo: true } }), d);
  const ahora = await horaDeEntrega(d.pedidoId, hora);
  const foto = d.foto ? await guardarImagen(d.foto) : null;
  let entregado = false;
  try {
    entregado = await prisma.$transaction((tx) => guardarEntrega(tx, { d, rutaId: ruta.id, foto, ahora }));
  } finally {
    if (!entregado && foto) await borrarImagen(foto.nombre);
  }
  if (!entregado) throw new AppError(409, "El pedido no está en tránsito");
  intentosFallidos.delete(d.pedidoId);
  await avisarEntrega(d, foto, ahora);
  await cobrarYLiquidarRuta(ruta.id);
}

/** Última foto de entrega de un pedido visible para el usuario. */
export async function fotoDeEntrega(u: UsuarioSesion, pedidoId: number): Promise<{ ruta: string; tipo: string }> {
  await obtenerPedidoVisible(u, pedidoId);
  const foto = await prisma.fotoEntrega.findFirst({ where: { entrega: { pedidoId }, tipo: CATEGORIA_FOTO }, orderBy: { id: "desc" } });
  if (!foto) throw new AppError(404, "El pedido no tiene foto de entrega");
  return { ruta: rutaImagen(foto.rutaArchivo), tipo: foto.rutaArchivo.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" };
}
