import { beforeEach, describe, expect, it } from "vitest";
import { ErrorApi } from "../api/cliente";
import { cuerpos, simularApi } from "../test/fetch";
import { olvidarReportes, reportarError, vigilarErrores } from "./reportarError";

let api: ReturnType<typeof simularApi>;
beforeEach(() => {
  olvidarReportes();
  api = simularApi({ "POST /errores-cliente": { status: 204 } });
  window.history.replaceState(null, "", "/empresa/pedidos/7?token=secreto#x");
});
const enviados = () => cuerpos(api, "/errores-cliente");

describe("reportarError: lo que manda", () => {
  it("manda el tipo, el mensaje con el nombre del error, el stack y la ruta sin «?» ni «#»", () => {
    const e = new TypeError("no hay lat");
    reportarError("render", e);
    expect(enviados()).toEqual([{ tipo: "render", mensaje: "TypeError: no hay lat", stack: expect.stringContaining("TypeError: no hay lat") as string, ruta: "/empresa/pedidos/7" }]);
    expect(JSON.stringify(enviados())).not.toContain("secreto");
  });

  it("recorta el mensaje a 500 y el stack a 12 líneas; un valor que no es Error va como texto y sin stack", () => {
    const e = new Error("x".repeat(600));
    e.stack = Array.from({ length: 30 }, (_, i) => `linea ${i}`).join("\n");
    reportarError("error", e);
    reportarError("promesa", "se rechazó con texto");
    const [a, b] = enviados();
    expect(String(a.mensaje)).toHaveLength(500);
    expect(String(a.stack).split("\n")).toHaveLength(12);
    expect(b).toEqual({ tipo: "promesa", mensaje: "se rechazó con texto", ruta: "/empresa/pedidos/7" });
  });

});

describe("reportarError: lo que no manda", () => {
  it("no manda ruido: errores de la API, red, cancelaciones, extensiones, ResizeObserver ni «Script error.»", () => {
    reportarError("promesa", new ErrorApi(500, "Error interno"));
    reportarError("promesa", new DOMException("cancelado", "AbortError"));
    const ext = new Error("x");
    ext.stack = "Error: x\n    at chrome-extension://abc/inject.js:1:1";
    reportarError("error", ext);
    reportarError("error", "ResizeObserver loop completed with undelivered notifications.");
    reportarError("error", "Script error.");
    expect(enviados()).toEqual([]);
  });

  it("el mismo error una sola vez y como mucho 5 por carga de página", () => {
    reportarError("error", new Error("igual"));
    reportarError("error", new Error("igual"));
    for (let i = 0; i < 10; i++) reportarError("error", new Error(`distinto ${i}`));
    expect(enviados()).toHaveLength(5);
  });

  it("si el reporte falla no lanza nada", async () => {
    simularApi({ "POST /errores-cliente": { sinRed: true } });
    expect(() => reportarError("error", new Error("sin red"))).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });
});

describe("vigilarErrores", () => {
  it("reporta los errores sin capturar y las promesas rechazadas sin manejar", () => {
    const ventana = new EventTarget() as Window;
    vigilarErrores(ventana);
    ventana.dispatchEvent(Object.assign(new Event("error"), { error: new Error("se escapó"), message: "se escapó" }));
    ventana.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new RangeError("fuera") }));
    ventana.dispatchEvent(Object.assign(new Event("error"), { error: null, message: "Uncaught algo" }));
    expect(enviados().map((c) => [c.tipo, c.mensaje])).toEqual([["error", "Error: se escapó"], ["promesa", "RangeError: fuera"], ["error", "Uncaught algo"]]);
  });
});
