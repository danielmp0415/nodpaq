import { z } from "zod";
import { config } from "../../config.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import { obtenerProveedor } from "../../ruteo/distancias.js";
import { round2 } from "../../ruteo/pricing.js";
import { ocupacionMedia } from "../../ruteo/rutas.consultas.js";
import { EstadoTransportista } from "../estados.js";
import { buscarPedidos } from "../pedidos/pedidos.service.js";

// Solo puntos dentro de República Dominicana: el cotizador público no paga distancias a cualquier lugar.
const enRD = z.object({ lat: z.number().min(17.3).max(20.1), lng: z.number().min(-72.1).max(-68.2) }).strict();
export const esquemaCotizacionPublica = z.object({ origen: enRD, destino: enRD, pesoKg: z.number().min(1).max(30_000) }).strict();
type CotizacionPublica = z.infer<typeof esquemaCotizacionPublica>;

/** Costo por km y capacidad promedio de los camiones de transportistas aprobados, y la del más grande. */
async function flota(): Promise<{ costoPorKm: number; capacidadKg: number; maximaKg: number }> {
  const { _avg: p, _max: max } = await prisma.camion.aggregate({
    where: { transportista: { estado: EstadoTransportista.APROBADO } },
    _avg: { costoPorKm: true, capacidadPesoKg: true }, _max: { capacidadPesoKg: true },
  });
  if (!p.costoPorKm || !p.capacidadPesoKg || !max.capacidadPesoKg) throw new AppError(503, "Todavía no hay camiones para cotizar");
  return { costoPorKm: p.costoPorKm.toNumber(), capacidadKg: p.capacidadPesoKg.toNumber(), maximaKg: max.capacidadPesoKg.toNumber() };
}

/** Estimado para el landing (sin cuenta). El precio real depende de con quién comparta la ruta: aquí se supone un
 * camión tan lleno como el promedio de las rutas (o como el umbral de cierre si aún no hay rutas) y que todos
 * recorren lo mismo, así que la parte de cada uno es su peso sobre la carga del camión. Nunca más que el camión solo. */
export async function cotizarPublico({ origen, destino, pesoKg }: CotizacionPublica) {
  const f = await flota();
  // Antes de consultar distancias: si ningún camión lo lleva, crear el pedido fallaría igual.
  if (pesoKg > f.maximaKg) throw new AppError(422, `El camión más grande lleva ${f.maximaKg} kg: divide la carga en varios pedidos`);
  const [matriz, ocupacion] = await Promise.all([obtenerProveedor().matriz([origen, destino]), ocupacionMedia(null)]);
  const km = matriz.km[0]?.[1] ?? 0;
  if (km < 1) throw new AppError(422, "Elige un origen y un destino distintos");
  const llenado = ocupacion > 0 ? ocupacion : config.ruteo.umbralCierreCapacidad;
  const participacion = Math.min(1, pesoKg / (f.capacidadKg * llenado));
  const precioCamion = round2(km * f.costoPorKm);
  return { distanciaKm: round2(km), precioCamion, precioEstimado: round2(precioCamion * participacion), participacion: Math.round(participacion * 10_000) / 10_000 };
}

export const esquemaRastreo = z.object({
  codigo: z.string().trim().regex(/^PED-?\d{1,9}$/i, "Código inválido (ej. PED-0142)"),
  correo: z.string().trim().toLowerCase().email().max(120),
}).strict();
type Rastreo = z.infer<typeof esquemaRastreo>;

const NO_ENCONTRADO = "No encontramos un pedido con ese código y correo";

/** ¿El correo es de un usuario de la empresa que hizo el pedido? Mismo error si no existe o no coincide: no da pistas. */
async function idVisible({ codigo, correo }: Rastreo): Promise<number> {
  const id = Number(codigo.replace(/\D/g, ""));
  const pedido = await prisma.pedido.findUnique({ where: { id }, select: { creadoPor: { select: { empresaId: true } } } });
  const usuario = pedido && await prisma.usuarioCliente.findFirst({ where: { correo, empresaId: pedido.creadoPor.empresaId }, select: { id: true } });
  if (!usuario) throw new AppError(404, NO_ENCONTRADO);
  return id;
}

/** Lo justo para seguir la carga: estado, provincias y horas. Sin direcciones, precios ni código de entrega. */
export async function rastrearPedido(datos: Rastreo) {
  const [p] = await buscarPedidos({ where: { id: await idVisible(datos) } });
  if (!p) throw new AppError(404, NO_ENCONTRADO);
  return {
    id: p.id, estado: p.estado, origen: p.origen.provincia, destino: p.destino.provincia, fechaRecogida: p.fechaRecogida,
    creadoEn: p.creadoEn, horaRecogidaEstimada: p.horaRecogidaEstimada, ventanaRecogida: p.ventanaRecogida,
    recogidoEn: p.recogidoEn, entregadoEn: p.entrega?.en ?? null,
  };
}
