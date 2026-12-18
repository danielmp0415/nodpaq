import { afterEach, describe, expect, it, vi } from "vitest";
import { rutaFalsa } from "../test/ruta";
import { marcarPendiente, rutasConCopia } from "./rutasConCopia";

const responder = (cuerpo: unknown) => vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200 }))));
const sinRed = () => vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });

describe("rutas del conductor con copia local", () => {
  it("con red devuelve las rutas, guarda la copia y no marca copia", async () => {
    responder([rutaFalsa(5)]);
    expect(await rutasConCopia()).toEqual({ rutas: [rutaFalsa(5)], copiaDe: null });
    expect(localStorage.getItem("rutas-conductor")).toContain('"id":5');
  });

  it("sin red devuelve la última copia con la hora en que se guardó", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-08T09:15:00-04:00"), toFake: ["Date"] });
    responder([rutaFalsa(5)]);
    await rutasConCopia();
    sinRed();
    expect(await rutasConCopia()).toEqual({ rutas: [rutaFalsa(5)], copiaDe: "2026-12-08T13:15:00.000Z" });
  });

  it("sin red y sin copia relanza el error de conexión", async () => {
    sinRed();
    await expect(rutasConCopia()).rejects.toThrow("No se pudo conectar con el servidor");
  });

});

describe("rutas del conductor: errores y paradas pendientes", () => {
  it("un error del servidor no usa la copia", async () => {
    responder([rutaFalsa(5)]);
    await rutasConCopia();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 500 }))));
    await expect(rutasConCopia()).rejects.toThrow();
  });

  it("marcarPendiente deja la parada hecha en la copia", async () => {
    const ruta = rutaFalsa(5);
    responder([ruta]);
    await rutasConCopia();
    const parada = ruta.paradas[0];
    marcarPendiente(parada.pedidoId, parada.tipo, "2026-12-08T10:00:00.000Z");
    sinRed();
    const { rutas } = await rutasConCopia();
    expect(rutas[0].paradas[0].completadaEn).toBe("2026-12-08T10:00:00.000Z");
    expect(rutas[0].paradas[0].porEnviar).toBe(true);
  });
});

describe("rutas del conductor: entrega fallida sin señal", () => {
  it("una no entrega sin señal deja la entrega hecha y agrega la devolución al final", async () => {
    const ruta = rutaFalsa(5);
    responder([ruta]);
    await rutasConCopia();
    const en = "2026-12-08T10:00:00.000Z";
    marcarPendiente(140, "NO_ENTREGA", en);
    sinRed();
    const { paradas } = (await rutasConCopia()).rutas[0];
    expect(paradas.find((p) => p.tipo === "ENTREGA" && p.pedidoId === 140)).toMatchObject({ completadaEn: en, porEnviar: true });
    expect(paradas.at(-1)).toMatchObject({ tipo: "DEVOLUCION", pedidoId: 140, completadaEn: null, orden: 4, direccion: ruta.paradas[0].direccion });
    marcarPendiente(140, "DEVOLUCION", en);
    expect((await rutasConCopia()).rutas[0].paradas.at(-1)).toMatchObject({ completadaEn: en, porEnviar: true });
  });
});
