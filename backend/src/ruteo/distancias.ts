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

function cuerpo(puntos: Coordenada[]): string {
  const waypoints = puntos.map((p) => ({
    waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } },
  }));
  return JSON.stringify({
    origins: waypoints,
    destinations: waypoints,
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
  });
}

async function pedirGoogle(apiKey: string, fetchFn: typeof fetch, puntos: Coordenada[]): Promise<unknown> {
  try {
    const res = await fetchFn(URL_GOOGLE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "originIndex,destinationIndex,distanceMeters,duration,condition",
      },
      body: cuerpo(puntos),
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

function aplicarElemento(m: Matriz, e: ElementoGoogle, vistos: Set<number>): void {
  const n = m.km.length;
  if (e.originIndex >= n || e.destinationIndex >= n) throw invalida();
  if (e.condition === "ROUTE_NOT_FOUND") throw new AppError(422, "No hay ruta por carretera entre los puntos");
  if (e.condition !== undefined && e.condition !== "ROUTE_EXISTS") throw invalida();
  const clave = e.originIndex * n + e.destinationIndex;
  if (vistos.has(clave)) throw invalida();
  vistos.add(clave);
  m.km[e.originIndex][e.destinationIndex] = e.distanceMeters / 1000;
  m.minutos[e.originIndex][e.destinationIndex] = Number.parseFloat(e.duration) / 60;
}

function armarMatriz(datos: unknown, n: number): Matriz {
  const parsed = respuestaGoogle.safeParse(datos);
  if (!parsed.success) throw invalida();
  const m: Matriz = { km: ceros(n), minutos: ceros(n) };
  const vistos = new Set<number>();
  for (const e of parsed.data) aplicarElemento(m, e, vistos);
  // Google omite los ceros (proto3), por eso se exige que llegue cada par (i,j) exactamente una vez.
  if (vistos.size !== n * n) throw invalida();
  for (let i = 0; i < n; i++) {
    m.km[i][i] = 0;
    m.minutos[i][i] = 0;
  }
  return m;
}

export function crearProveedorGoogle(apiKey: string, fetchFn: typeof fetch = fetch): ProveedorDistancias {
  return {
    async matriz(puntos) {
      if (puntos.length > MAX_PUNTOS) {
        throw new AppError(422, `Máximo ${MAX_PUNTOS} puntos por ruta`);
      }
      if (puntos.length === 0) return { km: [], minutos: [] };
      return armarMatriz(await pedirGoogle(apiKey, fetchFn, puntos), puntos.length);
    },
  };
}

let forzado: ProveedorDistancias | null = null;

export function obtenerProveedor(): ProveedorDistancias {
  if (forzado) return forzado;
  return config.googleMapsApiKey ? crearProveedorGoogle(config.googleMapsApiKey) : proveedorHaversine;
}

/** Solo para pruebas: null vuelve al proveedor por defecto. */
export function usarProveedor(p: ProveedorDistancias | null): void {
  forzado = p;
}
