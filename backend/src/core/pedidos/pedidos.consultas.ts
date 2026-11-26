import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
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

function coordenada(lat: Prisma.Decimal | null, lng: Prisma.Decimal | null): Coordenada {
  if (lat === null || lng === null) throw new Error("pedido sin coordenadas");
  return { lat: lat.toNumber(), lng: lng.toNumber() };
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
    origen: { ...coordenada(p.origenLat, p.origenLng), direccion: p.origenDireccion, provincia: p.origenProvincia },
    destino: { ...coordenada(p.destinoLat, p.destinoLng), direccion: p.destinoDireccion, provincia: p.destinoProvincia },
    pesoKg: p.pesoKg.toNumber(),
    volumenM3: p.volumenM3.toNumber(),
    fechaRecogida: p.fechaRecogida,
  }));
}
