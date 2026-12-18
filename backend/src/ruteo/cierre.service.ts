import type { Prisma, Ruta } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { camionMasBarato, type CamionRuteo } from "../core/camiones/camiones.service.js";
import { EstadoFactura, EstadoRuta } from "../core/estados.js";
import { siguienteNcf } from "../pagos/ncf.js";
import { marcarProgramados, recotizarPedidos, resumenesDePedidos, type ResumenPedido } from "../core/pedidos/pedidos.consultas.js";
import { corteDe, fechaLocal, parsearFecha } from "../lib/fechas.js";
import { serializar } from "../lib/serializar.js";
import { cargarRuta, horarioDe, medir } from "./consolidacion.service.js";
import type { Parada } from "./insercion.js";
import { round2 } from "./pricing.js";
import { registrarError, registrarEvento } from "../lib/registro.js";
import { horaLocal, pad4 } from "../notificaciones/notificaciones.service.js";
import { dejarAvisoDeRuta } from "../notificaciones/transportista.service.js";

type Precio = { precioCotizado: number; precioIndividual: number };
/** Lo que cambia en la ruta y en sus pedidos al pasar a un camión más barato. */
type CambioCamion = { ruta: Prisma.RutaUncheckedUpdateManyInput; precios: Map<number, Precio> };
type Cierre = { ruta: Ruta; secuencia: Parada[]; horas: Date[]; llegada: Date; precios: Map<number, Precio>; cambioRuta?: CambioCamion["ruta"]; ahora: Date };

/** La ruta se abre con el camión más grande para que quepan más pedidos; al cerrar ya se conoce la carga real y pasa al
 * camión libre más barato donde cabe. Orden, km y horas no cambian: todo baja en proporción al costo por km, así que
 * ningún precio sube ni supera el envío individual. */
async function cambiarCamion(ruta: Ruta, camion: CamionRuteo, resumenes: Map<number, ResumenPedido>): Promise<CambioCamion | null> {
  const carga = { pesoKg: ruta.pesoOcupadoKg.toNumber(), volumenM3: ruta.volumenOcupadoM3.toNumber() };
  const nuevo = await camionMasBarato({ camion, conductorId: ruta.conductorId }, { carga, fecha: ruta.fechaSalida });
  if (!nuevo) return null;
  const rebajar = (monto: number) => round2((monto * nuevo.camion.costoPorKm) / camion.costoPorKm);
  return {
    ruta: {
      camionPlaca: nuevo.camion.placa, conductorId: nuevo.conductorId, costoTotal: rebajar(ruta.costoTotal.toNumber()),
      tarifaKg: rebajar(ruta.tarifaKg.toNumber()), tarifaM3: rebajar(ruta.tarifaM3.toNumber()),
    },
    precios: new Map([...resumenes].map(([id, r]) => [id, { precioCotizado: rebajar(r.precioCotizado), precioIndividual: rebajar(r.precioIndividual) }])),
  };
}

export function datosFactura(pedidoId: number, subtotal: number, ahora: Date) {
  const itbis = round2(subtotal * config.itbis);
  return { pedidoId, subtotal, itbis, total: round2(subtotal + itbis), estado: EstadoFactura.EMITIDA, emitidaEn: ahora };
}

/** Todo o nada; el `updateMany` con estado ABIERTA evita que dos cierres simultáneos emitan facturas dos veces. */
async function guardarCierre(tx: Prisma.TransactionClient, c: Cierre): Promise<boolean> {
  const { count } = await tx.ruta.updateMany({
    where: { id: c.ruta.id, estado: EstadoRuta.ABIERTA },
    data: { estado: EstadoRuta.PROGRAMADA, fechaSalida: c.horas[0], llegadaEstimada: c.llegada, ...c.cambioRuta },
  });
  if (count !== 1) return false;
  for (const [i, p] of c.secuencia.entries()) {
    await tx.paradaRuta.update({ where: { pedidoId_tipo: { pedidoId: p.pedidoId, tipo: p.tipo } }, data: { horaEstimada: c.horas[i] } });
  }
  if (c.cambioRuta) await recotizarPedidos(tx, c.precios);
  const ids = [...c.precios.keys()];
  const facturas = [];
  for (const id of ids) facturas.push({ ...datosFactura(id, c.precios.get(id)!.precioCotizado, c.ahora), ncf: await siguienteNcf(tx, c.ahora) });
  await tx.factura.createMany({ data: facturas });
  await marcarProgramados(tx, ids);
  return true;
}

/** Cierra la ruta (RF-04.3, RF-05.1–05.4): camión más barato donde cabe la carga, horas de parada, llegada final, facturas y pedidos PROGRAMADO.
 * Devuelve si la cerró: no hace nada si no está ABIERTA o no tiene pedidos. */
/** RF-06.7: la ruta cerrada ya tiene camión y conductor fijos (pudo cambiar de camión): se avisa con la fila final. */
async function avisarAsignacion(rutaId: number): Promise<void> {
  const r = await prisma.ruta.findUniqueOrThrow({ where: { id: rutaId } });
  const asunto = `Ruta R-${pad4(r.id)} asignada: sale el ${fechaLocal(r.fechaSalida)} a las ${horaLocal(r.fechaSalida)}`;
  await dejarAvisoDeRuta(r, { tipo: "RUTA_ASIGNADA", asunto });
}

export async function cerrarRuta(rutaId: number, ahora: Date): Promise<boolean> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId } });
  if (ruta?.estado !== EstadoRuta.ABIERTA) return false;
  const { camion, secuencia, pedidos } = await cargarRuta(ruta);
  if (pedidos.length === 0) return false;
  const [dist, resumenes] = await Promise.all([medir(pedidos), resumenesDePedidos(pedidos.map((p) => p.id))]);
  const { horas, llegada } = horarioDe({ secuencia, pedidos, minutos: dist.minutos });
  const cambio = await cambiarCamion(ruta, camion, resumenes);
  const cerrada = await prisma.$transaction((tx) => guardarCierre(tx, { ruta, secuencia, horas, llegada, precios: cambio?.precios ?? resumenes, cambioRuta: cambio?.ruta, ahora }));
  if (!cerrada) return false;
  registrarEvento("ruta_cerrada", { ruta: rutaId, pedidos: pedidos.length, placa: cambio?.ruta?.camionPlaca ?? ruta.camionPlaca });
  await avisarAsignacion(rutaId).catch((e: unknown) => registrarError(`No se pudo avisar la ruta ${rutaId}:`, e));
  return true;
}

/** Cierra las rutas ABIERTA cuyo corte ya pasó, empezando por la del camión más barato: al cambiar lo deja libre para las
 * que van en uno más caro. Pasa por la cola para no cruzarse con un pedido que se está consolidando. */
export async function cerrarRutasVencidas(ahora: Date): Promise<number> {
  const abiertas = await prisma.ruta.findMany({ where: { estado: EstadoRuta.ABIERTA }, orderBy: [{ camion: { costoPorKm: "asc" } }, { id: "desc" }] });
  const vencidas = abiertas.filter((r) => corteDe(parsearFecha(fechaLocal(r.fechaSalida))) <= ahora);
  let cerradas = 0;
  for (const r of vencidas) {
    try {
      if (await serializar(() => cerrarRuta(r.id, ahora))) cerradas++;
    } catch (e) {
      registrarError(`No se pudo cerrar la ruta ${r.id}:`, e);
    }
  }
  return cerradas;
}
