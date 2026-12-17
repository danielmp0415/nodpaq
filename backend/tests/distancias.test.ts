import { afterEach, describe, expect, it, vi } from "vitest";
import {
  conRespaldo,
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

/** Google falso: responde la grilla completa orígenes × destinos que le piden, 1 km y 1 min por tramo. */
function googleFalso() {
  return vi.fn((_url: string | URL | Request, init?: RequestInit) => {
    const { origins, destinations } = JSON.parse(init?.body as string) as { origins: unknown[]; destinations: unknown[] };
    const grilla = origins.flatMap((_, o) => destinations.map((_d, d) => elem(o, d, { distanceMeters: 1000, duration: "60s" })));
    return Promise.resolve(respuesta(grilla));
  });
}
const tamano = (f: ReturnType<typeof googleFalso>, i: number) => {
  const b = JSON.parse(f.mock.calls[i][1]?.body as string) as { origins: unknown[]; destinations: unknown[] };
  return [b.origins.length, b.destinations.length];
};

describe("caché de Google", () => {
  const puertoPlata = { lat: 19.7934, lng: -70.6884 };

  it("los pares ya consultados no se vuelven a pedir", async () => {
    const fetchFn = googleFalso();
    const google = crearProveedorGoogle("K", fetchFn);
    await google.matriz(par);
    const m = await google.matriz([santiago, santoDomingo]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(m.km[0][1]).toBe(1);
  });

  it("un punto nuevo pide solo su fila y su columna", async () => {
    const fetchFn = googleFalso();
    const google = crearProveedorGoogle("K", fetchFn);
    await google.matriz(par);
    const m = await google.matriz([santoDomingo, santiago, puertoPlata]);
    expect(tamano(fetchFn, 1)).toEqual([3, 1]); // todos → nuevo
    expect(tamano(fetchFn, 2)).toEqual([1, 2]); // nuevo → los de antes
    expect(m.km[2][0]).toBe(1);
    expect(m.km[0][2]).toBe(1);
    expect(m.minutos[1][2]).toBe(1);
  });

  it("puntos repetidos: se piden una vez y entre ellos la distancia es 0", async () => {
    const fetchFn = googleFalso();
    const m = await crearProveedorGoogle("K", fetchFn).matriz([santoDomingo, santiago, santoDomingo]);
    expect(tamano(fetchFn, 0)).toEqual([2, 2]);
    expect(m.km[0][2]).toBe(0);
    expect(m.km[2][1]).toBe(1);
  });
});

describe("conRespaldo", () => {
  it("si Google falla (502), calcula en línea recta y lo registra", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const caido = { matriz: () => Promise.reject(new AppError(502, "No se pudo consultar el servicio de distancias")) };
    expect(await conRespaldo(caido).matriz(par)).toEqual(await proveedorHaversine.matriz(par));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("línea recta"));
  });

  it("los errores del pedido (422) no se tapan", async () => {
    const sinRuta = { matriz: () => Promise.reject(new AppError(422, "No hay ruta por carretera entre los puntos")) };
    expect((await falla(conRespaldo(sinRuta).matriz(par))).status).toBe(422);
  });
});
