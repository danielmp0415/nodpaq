import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errores.js";
import type { Coordenada } from "../../ruteo/distancias.js";

// Lo que el módulo de ruteo puede leer de los pedidos (frontera RNF-05).
export type Punto = Coordenada & { direccion: string; provincia: string };
export type DatosRuteoPedido = {
  id: number;
  empresaId: number;
  origen: Punto;
  destino: Punto;
  pesoKg: number;
  volumenM3: number;
  fechaRecogida: Date;
};

type Decimales = { id: number; lat: Prisma.Decimal | null; lng: Prisma.Decimal | null };

function coordenada({ id, lat, lng }: Decimales): Coordenada {
  if (lat === null || lng === null) throw new AppError(409, `El pedido ${id} no tiene coordenadas; no se puede consolidar su ruta`);
  return { lat: lat.toNumber(), lng: lng.toNumber() };
}

/** Ids de los pedidos asignados a la ruta. */
export async function pedidosDeRuta(rutaId: number): Promise<number[]> {
  const filas = await prisma.pedido.findMany({ where: { rutaId }, select: { id: true }, orderBy: { id: "asc" } });
  return filas.map((p) => p.id);
}

export async function datosRuteo(ids: number[]): Promise<DatosRuteoPedido[]> {
  const filas = await prisma.pedido.findMany({
    where: { id: { in: ids } },
    include: { creadoPor: { select: { empresaId: true } } },
    orderBy: { id: "asc" },
  });
  return filas.map((p) => ({
    id: p.id,
    empresaId: p.creadoPor.empresaId,
    origen: { ...coordenada({ id: p.id, lat: p.origenLat, lng: p.origenLng }), direccion: p.origenDireccion, provincia: p.origenProvincia },
    destino: { ...coordenada({ id: p.id, lat: p.destinoLat, lng: p.destinoLng }), direccion: p.destinoDireccion, provincia: p.destinoProvincia },
    pesoKg: p.pesoKg.toNumber(),
    volumenM3: p.volumenM3.toNumber(),
    fechaRecogida: p.fechaRecogida,
  }));
}
