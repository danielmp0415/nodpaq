import { prisma } from "../db.js";
import { obtenerCamion } from "../core/camiones/camiones.service.js";
import { EstadoRuta } from "../core/estados.js";
import { datosRuteo, pedidosDeRuta } from "../core/pedidos/pedidos.consultas.js";
import { AppError } from "../http/errores.js";

export type ParadaPlan = {
  orden: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; lat: number; lng: number; direccion: string; horaEstimada: Date | null;
};
// `cargas` lleva el pedidoId solo dentro del servidor: la capa HTTP lo cambia por una etiqueta.
export type Ocupacion = {
  capacidadPesoKg: number; capacidadVolumenM3: number; cargas: { pedidoId: number; pesoKg: number; volumenM3: number }[];
};
export type PlanDeRuta = { rutaId: number; estado: EstadoRuta; distanciaTotalKm: number; paradas: ParadaPlan[]; ocupacion: Ocupacion };

/** Hora estimada de recogida de cada pedido (null si aún no se calcula). */
export async function horasDeRecogida(ids: number[]): Promise<Map<number, Date | null>> {
  const filas = await prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids }, tipo: "RECOGIDA" }, select: { pedidoId: true, horaEstimada: true } });
  return new Map(filas.map((f) => [f.pedidoId, f.horaEstimada]));
}

export async function planDeRuta(rutaId: number): Promise<PlanDeRuta> {
  const ruta = await prisma.ruta.findUnique({ where: { id: rutaId } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  const ids = await pedidosDeRuta(rutaId);
  const [datos, filas, camion] = await Promise.all([
    datosRuteo(ids),
    prisma.paradaRuta.findMany({ where: { pedidoId: { in: ids } }, orderBy: { orden: "asc" } }),
    obtenerCamion(ruta.camionPlaca),
  ]);
  const porId = new Map(datos.map((d) => [d.id, d]));
  const paradas = filas.map((f): ParadaPlan => {
    const d = porId.get(f.pedidoId)!;
    const tipo = f.tipo === "ENTREGA" ? "ENTREGA" : "RECOGIDA";
    const punto = tipo === "ENTREGA" ? d.destino : d.origen;
    return { orden: f.orden, tipo, pedidoId: f.pedidoId, lat: punto.lat, lng: punto.lng, direccion: punto.direccion, horaEstimada: f.horaEstimada };
  });
  const cargas = paradas
    .filter((p) => p.tipo === "RECOGIDA")
    .map((p) => ({ pedidoId: p.pedidoId, pesoKg: porId.get(p.pedidoId)!.pesoKg, volumenM3: porId.get(p.pedidoId)!.volumenM3 }));
  return {
    rutaId, estado: ruta.estado as EstadoRuta, distanciaTotalKm: ruta.distanciaTotalKm?.toNumber() ?? 0, paradas,
    ocupacion: { capacidadPesoKg: camion.capacidadPesoKg, capacidadVolumenM3: camion.capacidadVolumenM3, cargas },
  };
}
