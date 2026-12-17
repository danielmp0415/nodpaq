import { z } from "zod";
import { config } from "../config.js";
import { AppError } from "../http/errores.js";
import { registrarError } from "../lib/registro.js";

export type Coordenada = { lat: number; lng: number };
export type Matriz = { km: number[][]; minutos: number[][] };
export interface ProveedorDistancias {
  matriz(puntos: Coordenada[]): Promise<Matriz>;
}

const FACTOR_VIAL = 1.3;
const VELOCIDAD_KMH = 50;
// shortcut: máx 25 puntos (~11 pedidos por ruta); dividir en bloques si se necesitan rutas más grandes
export const MAX_PUNTOS = 25;
const URL_GOOGLE = "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix";

const ceros = (n: number): number[][] => Array.from({ length: n }, () => new Array<number>(n).fill(0));

function haversineKm(a: Coordenada, b: Coordenada): number {
  const rad = (g: number): number => (g * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const proveedorHaversine: ProveedorDistancias = {
  matriz(puntos) {
    const m: Matriz = { km: ceros(puntos.length), minutos: ceros(puntos.length) };
    puntos.forEach((a, i) =>
      puntos.forEach((b, j) => {
        m.km[i][j] = haversineKm(a, b) * FACTOR_VIAL;
        m.minutos[i][j] = (m.km[i][j] / VELOCIDAD_KMH) * 60;
      }),
    );
    return Promise.resolve(m);
  },
};

// La respuesta de Google es entrada externa: se valida antes de usarla.
const respuestaGoogle = z.array(
  z.object({
    originIndex: z.number().int().min(0).default(0),
    destinationIndex: z.number().int().min(0).default(0),
    distanceMeters: z.number().min(0).default(0),
    duration: z.string().regex(/^\d+(\.\d+)?s$/).default("0s"),
    condition: z.string().optional(),
  }),
);

type Consulta = { origenes: Coordenada[]; destinos: Coordenada[] };
type Tramo = { km: number; minutos: number };

function cuerpo({ origenes, destinos }: Consulta): string {
  const waypoints = (ps: Coordenada[]) => ps.map((p) => ({ waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } } }));
  return JSON.stringify({
    origins: waypoints(origenes),
    destinations: waypoints(destinos),
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
  });
}

async function pedirGoogle(apiKey: string, fetchFn: typeof fetch, consulta: Consulta): Promise<unknown> {
  try {
    const res = await fetchFn(URL_GOOGLE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "originIndex,destinationIndex,distanceMeters,duration,condition",
      },
      body: cuerpo(consulta),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return await res.json();
    registrarError(`Distancias: Google respondió HTTP ${res.status}`);
  } catch (e) {
    // error de red, timeout o JSON ilegible: se informa abajo como 502 (solo el tipo de error en el log: nada de la solicitud)
    registrarError(`Distancias: fallo al consultar Google (${e instanceof Error ? e.name : "error"})`);
  }
  throw new AppError(502, "No se pudo consultar el servicio de distancias");
}

type ElementoGoogle = z.infer<typeof respuestaGoogle>[number];

const invalida = (): AppError => new AppError(502, "Respuesta inválida del servicio de distancias");

function aplicarElemento(t: Tramo[][], e: ElementoGoogle, vistos: Set<number>): void {
  const columnas = t[0].length;
  if (e.originIndex >= t.length || e.destinationIndex >= columnas) throw invalida();
  if (e.condition === "ROUTE_NOT_FOUND") throw new AppError(422, "No hay ruta por carretera entre los puntos");
  if (e.condition !== undefined && e.condition !== "ROUTE_EXISTS") throw invalida();
  const clave = e.originIndex * columnas + e.destinationIndex;
  if (vistos.has(clave)) throw invalida();
  vistos.add(clave);
  t[e.originIndex][e.destinationIndex] = { km: e.distanceMeters / 1000, minutos: Number.parseFloat(e.duration) / 60 };
}

/** Tramos filas × columnas; Google omite los ceros (proto3), por eso se exige que llegue cada par exactamente una vez. */
function armarTramos(datos: unknown, filas: number, columnas: number): Tramo[][] {
  const parsed = respuestaGoogle.safeParse(datos);
  if (!parsed.success) throw invalida();
  const t: Tramo[][] = Array.from({ length: filas }, () => new Array<Tramo>(columnas));
  const vistos = new Set<number>();
  for (const e of parsed.data) aplicarElemento(t, e, vistos);
  if (vistos.size !== filas * columnas) throw invalida();
  return t;
}

const punto = (p: Coordenada) => `${p.lat},${p.lng}`;
const par = (a: Coordenada, b: Coordenada) => `${punto(a)}>${punto(b)}`;

// Google cobra por par y, sin tráfico (TRAFFIC_UNAWARE), la distancia entre dos puntos no cambia: cada par se pide una
// vez y a Google solo van las filas y columnas de los puntos nuevos (agregar un pedido a una ruta de n puntos: ~4n pares, no n²).
// shortcut: la caché vive en memoria, se pierde al reiniciar y se vacía al pasar MAX_CACHE pares; con varias instancias, guardarla en la BD.
const MAX_CACHE = 50_000;

export function crearProveedorGoogle(apiKey: string, fetchFn: typeof fetch = fetch): ProveedorDistancias {
  const cache = new Map<string, Tramo>();
  async function consultar(consulta: Consulta, tramos: Map<string, Tramo>): Promise<void> {
    const { origenes, destinos } = consulta;
    if (origenes.length === 0 || destinos.length === 0) return;
    const t = armarTramos(await pedirGoogle(apiKey, fetchFn, consulta), origenes.length, destinos.length);
    if (cache.size > MAX_CACHE) cache.clear();
    origenes.forEach((o, i) => destinos.forEach((d, j) => {
      tramos.set(par(o, d), t[i][j]);
      cache.set(par(o, d), t[i][j]);
    }));
  }
  return {
    async matriz(puntos) {
      if (puntos.length > MAX_PUNTOS) throw new AppError(422, `Máximo ${MAX_PUNTOS} puntos por ruta`);
      const unicos = [...new Map(puntos.map((p) => [punto(p), p])).values()];
      // Copia local de lo ya conocido: vaciar la caché a mitad de camino no deja huecos en esta matriz.
      const tramos = new Map(unicos.flatMap((a) => unicos.map((b): [string, Tramo | undefined] => [par(a, b), cache.get(par(a, b))]))
        .filter((e): e is [string, Tramo] => e[1] !== undefined));
      // Conocido: ya tiene los dos sentidos con cada conocido anterior. Los demás son nuevos y piden su fila y su columna.
      const conocidos: Coordenada[] = [];
      for (const a of unicos) if (conocidos.every((b) => tramos.has(par(a, b)) && tramos.has(par(b, a)))) conocidos.push(a);
      const base = conocidos.length > 1 ? conocidos : []; // con uno solo no hay nada que ahorrar: una sola consulta completa
      const nuevos = unicos.filter((p) => !base.includes(p));
      await consultar({ origenes: unicos, destinos: nuevos }, tramos);
      await consultar({ origenes: nuevos, destinos: base }, tramos);
      return armarMatriz(puntos, tramos);
    },
  };
}

/** Matriz de los puntos (en su orden, con repetidos) a partir de los tramos; mismo punto: 0. */
function armarMatriz(puntos: Coordenada[], tramos: Map<string, Tramo>): Matriz {
  const m: Matriz = { km: ceros(puntos.length), minutos: ceros(puntos.length) };
  puntos.forEach((a, i) => puntos.forEach((b, j) => {
    if (punto(a) === punto(b)) return;
    const t = tramos.get(par(a, b))!;
    m.km[i][j] = t.km;
    m.minutos[i][j] = t.minutos;
  }));
  return m;
}

/** Si Google no responde, esa consulta se calcula en línea recta: crear pedidos no debe depender de un proveedor externo. */
export function conRespaldo(proveedor: ProveedorDistancias): ProveedorDistancias {
  return {
    matriz: (puntos) => proveedor.matriz(puntos).catch((e: unknown) => {
      if (!(e instanceof AppError) || e.status !== 502) throw e; // 422 (sin carretera, demasiados puntos) es del pedido, no de Google
      registrarError("Distancias: Google no está disponible; se usa la distancia en línea recta");
      return proveedorHaversine.matriz(puntos);
    }),
  };
}

let forzado: ProveedorDistancias | null = null;
let google: ProveedorDistancias | null = null; // uno por proceso: así la caché se comparte entre pedidos

export function obtenerProveedor(): ProveedorDistancias {
  if (forzado) return forzado;
  if (!config.googleMapsApiKey) return proveedorHaversine;
  google ??= conRespaldo(crearProveedorGoogle(config.googleMapsApiKey));
  return google;
}

/** Solo para pruebas: null vuelve al proveedor por defecto. */
export function usarProveedor(p: ProveedorDistancias | null): void {
  forzado = p;
}
