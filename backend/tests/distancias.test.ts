import { afterEach, describe, expect, it, vi } from "vitest";
import {
  crearProveedorGoogle,
  obtenerProveedor,
  proveedorHaversine,
  usarProveedor,
} from "../src/ruteo/distancias.js";
import { AppError } from "../src/http/errores.js";

const santoDomingo = { lat: 18.4861, lng: -69.9312 };
const santiago = { lat: 19.4517, lng: -70.697 };
const par = [santoDomingo, santiago];

const respuesta = (cuerpo: unknown, status = 200): Response =>
  new Response(JSON.stringify(cuerpo), { status });
const elem = (o: number, d: number, extra: object = {}): object => ({
  originIndex: o,
  destinationIndex: d,
  condition: "ROUTE_EXISTS",
  ...extra,
});

async function falla(p: Promise<unknown>): Promise<AppError> {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(AppError);
  return e as AppError;
}

afterEach(() => {
  usarProveedor(null);
  vi.restoreAllMocks();
});

describe("haversine", () => {
  it("diagonal 0, simétrica, Santo Domingo→Santiago ≈ 174 km", async () => {
    const m = await proveedorHaversine.matriz(par);
    expect(m.km[0][0]).toBe(0);
    expect(m.km[0][1]).toBeCloseTo(m.km[1][0]);
    expect(m.km[0][1]).toBeGreaterThan(165);
    expect(m.km[0][1]).toBeLessThan(185);
    expect(m.minutos[0][1]).toBeCloseTo((m.km[0][1] / 50) * 60);
  });
});

describe("google", () => {
  it("envía clave y field mask, y convierte metros/segundos", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      respuesta([
        elem(0, 1, { distanceMeters: 2000, duration: "600s" }),
        elem(1, 0, { distanceMeters: 2500, duration: "660s" }),
        elem(0, 0),
        elem(1, 1),
      ]),
    );
    const m = await crearProveedorGoogle("KEY", fetchFn).matriz(par);
    expect(m.km[0][1]).toBe(2);
    expect(m.minutos[1][0]).toBe(11);
    expect(m.km[0][0]).toBe(0);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix");
    expect(init.headers["X-Goog-Api-Key"]).toBe("KEY");
    expect(init.headers["X-Goog-FieldMask"]).toContain("distanceMeters");
  });

  it("HTTP no-OK → AppError 502", async () => {
    const fetchFn = vi.fn().mockResolvedValue(respuesta({}, 500));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await falla(crearProveedorGoogle("K", fetchFn).matriz(par))).status).toBe(502);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("HTTP 500"));
  });

  it("error de red → AppError 502", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error("red"));
    expect((await falla(crearProveedorGoogle("K", fetchFn).matriz(par))).status).toBe(502);
  });

  it("ROUTE_NOT_FOUND → AppError 422", async () => {
    const fetchFn = vi.fn().mockResolvedValue(respuesta([{ ...elem(0, 1), condition: "ROUTE_NOT_FOUND" }]));
    const e = await falla(crearProveedorGoogle("K", fetchFn).matriz(par));
    expect(e.status).toBe(422);
    expect(e.message).toBe("No hay ruta por carretera entre los puntos");
  });

  it("respuesta con forma inesperada o índices fuera de rango → 502", async () => {
    for (const cuerpo of [{ no: "arreglo" }, [elem(0, 5)], [elem(0, 1, { duration: "abc" })]]) {
      const fetchFn = vi.fn().mockResolvedValue(respuesta(cuerpo));
      expect((await falla(crearProveedorGoogle("K", fetchFn).matriz(par))).status).toBe(502);
    }
  });

  it("respuesta incompleta, duplicada o con condition desconocida → 502", async () => {
    const completa = [elem(0, 1), elem(1, 0), elem(0, 0), elem(1, 1)];
    const casos = [
      completa.slice(0, 3),
      [...completa.slice(0, 3), elem(0, 0)],
      [...completa.slice(0, 3), elem(1, 1, { condition: "OTRA" })],
    ];
    for (const cuerpo of casos) {
      const fetchFn = vi.fn().mockResolvedValue(respuesta(cuerpo));
      expect((await falla(crearProveedorGoogle("K", fetchFn).matriz(par))).status).toBe(502);
    }
  });

  it("fuerza la diagonal a 0", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      respuesta([elem(0, 1), elem(1, 0), elem(0, 0, { distanceMeters: 500, duration: "60s" }), elem(1, 1)]),
    );
    const m = await crearProveedorGoogle("K", fetchFn).matriz(par);
    expect(m.km[0][0]).toBe(0);
    expect(m.minutos[0][0]).toBe(0);
  });

  it("más de 25 puntos → AppError 422 sin llamar a fetch", async () => {
    const fetchFn = vi.fn();
    const e = await falla(crearProveedorGoogle("K", fetchFn).matriz(Array.from({ length: 26 }, () => santoDomingo)));
    expect(e.status).toBe(422);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("sin puntos devuelve matriz vacía sin llamar a fetch", async () => {
    const fetchFn = vi.fn();
    expect(await crearProveedorGoogle("K", fetchFn).matriz([])).toEqual({ km: [], minutos: [] });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("obtenerProveedor", () => {
  it("sin clave usa haversine y usarProveedor lo reemplaza", () => {
    expect(obtenerProveedor()).toBe(proveedorHaversine);
    const falso = { matriz: vi.fn() };
    usarProveedor(falso);
    expect(obtenerProveedor()).toBe(falso);
  });
});
