import { describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../api/cliente";
import { almacenEnMemoria } from "../test/colaFalsa";
import { cuerpos, simularApi } from "../test/fetch";
import { crearCola, type Pendiente } from "./colaOffline";

const base = { rutaId: 3, etiqueta: "PED-0148 · Distribuidora Ozama", hechaEn: "2026-12-08T10:00:00-04:00" };
const recogida = (usuarioId = 1, pedidoId = 148) => ({ ...base, usuarioId, pedidoId, tipo: "RECOGIDA" as const });
const entrega = (usuarioId = 1, pedidoId = 148) => ({ ...base, usuarioId, pedidoId, tipo: "ENTREGA" as const, cuerpo: { codigo: "123456", recibidoPor: "Ana", bultosCompletos: true } });

function preparar(respuestas: (number | null)[] = []) {
  const enviar = vi.fn((p: Pendiente) => {
    void p;
    const status = respuestas.shift() ?? null;
    const mensaje = status === 400 ? "La hora de la confirmación no es válida" : `Error ${status}`;
    return status === null ? Promise.resolve() : Promise.reject(new ErrorApi(status, mensaje));
  });
  return { cola: crearCola(almacenEnMemoria(), enviar), enviar };
}

describe("cola: orden y respuestas del servidor", () => {
  it("envía en orden de encolado, la recogida antes que su entrega, y vacía la cola", async () => {
    const { cola, enviar } = preparar();
    await cola.encolar(recogida());
    await cola.encolar(entrega());
    expect(await cola.sincronizar(1)).toBe("listo");
    expect(enviar.mock.calls.map(([p]) => p.tipo)).toEqual(["RECOGIDA", "ENTREGA"]);
    expect((await cola.estado(1)).pendientes).toEqual([]);
  });

  it("409 se quita sin aviso: ya estaba registrada", async () => {
    const { cola } = preparar([409]);
    await cola.encolar(entrega());
    await cola.sincronizar(1);
    expect(await cola.estado(1)).toEqual({ pendientes: [], avisos: [] });
  });

  it("422 y 400 se quitan y dejan un aviso que nombra la parada", async () => {
    const { cola } = preparar([422, 400]);
    await cola.encolar(entrega(1, 148));
    await cola.encolar(entrega(1, 149));
    await cola.sincronizar(1);
    const { pendientes, avisos } = await cola.estado(1);
    expect(pendientes).toEqual([]);
    expect(avisos.map((a) => a.texto)).toEqual([
      "PED-0148 · Distribuidora Ozama: código incorrecto, vuelve a confirmar la entrega",
      "PED-0148 · Distribuidora Ozama: pasó demasiado tiempo sin señal, vuelve a confirmar",
    ]);
    await cola.cerrarAviso(avisos[0].id);
    expect((await cola.estado(1)).avisos).toHaveLength(1);
  });

});

describe("cola: reintentos y sesión", () => {
  it.each([0, 429, 500])("%i deja el elemento y no intenta los siguientes", async (status) => {
    const { cola, enviar } = preparar([status]);
    await cola.encolar(recogida());
    await cola.encolar(entrega());
    expect(await cola.sincronizar(1)).toBe("listo");
    expect(enviar).toHaveBeenCalledTimes(1);
    expect((await cola.estado(1)).pendientes).toHaveLength(2);
  });

  it("401 devuelve 'sesion' y no borra nada", async () => {
    const { cola } = preparar([401]);
    await cola.encolar(entrega());
    expect(await cola.sincronizar(1)).toBe("sesion");
    expect((await cola.estado(1)).pendientes).toHaveLength(1);
  });

});

describe("cola: usuarios, concurrencia y suscriptores", () => {
  it("solo ve y envía lo del usuario con sesión", async () => {
    const { cola, enviar } = preparar();
    await cola.encolar(entrega(1));
    expect(await cola.estado(2)).toEqual({ pendientes: [], avisos: [] });
    await cola.sincronizar(2);
    expect(enviar).not.toHaveBeenCalled();
    expect((await cola.estado(1)).pendientes).toHaveLength(1);
  });

  it("dos sincronizaciones a la vez no envían dos veces lo mismo", async () => {
    const { cola, enviar } = preparar();
    await cola.encolar(entrega());
    await Promise.all([cola.sincronizar(1), cola.sincronizar(1)]);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("avisa a los suscriptores cuando cambia", async () => {
    const { cola } = preparar();
    const oyente = vi.fn();
    const quitar = cola.suscribir(oyente);
    await cola.encolar(entrega());
    expect(oyente).toHaveBeenCalled();
    quitar();
    oyente.mockClear();
    await cola.sincronizar(1);
    expect(oyente).not.toHaveBeenCalled();
  });
});

describe("cola: escrituras simultáneas", () => {
  it("encolar mientras se sincroniza no pisa lo nuevo", async () => {
    const memoria = almacenEnMemoria();
    const lento = { leer: () => new Promise<Awaited<ReturnType<typeof memoria.leer>>>((ok) => setTimeout(() => void memoria.leer().then(ok), 5)),
      guardar: (d: Parameters<typeof memoria.guardar>[0]) => new Promise<void>((ok) => setTimeout(() => void memoria.guardar(d).then(ok), 5)) };
    const cola = crearCola(lento, () => Promise.resolve());
    await cola.encolar(entrega(1, 148));
    await Promise.all([cola.sincronizar(1), cola.encolar(entrega(1, 149))]);
    expect((await cola.estado(1)).pendientes.map((p) => p.pedidoId)).toContain(149);
  });

  it.each([403, 404, 413])("%i no bloquea la cola: se quita con aviso y sigue con el siguiente", async (status) => {
    const { cola, enviar } = preparar([status]);
    await cola.encolar(entrega(1, 148));
    await cola.encolar(entrega(1, 149));
    await cola.sincronizar(1);
    expect(enviar).toHaveBeenCalledTimes(2);
    const { pendientes, avisos } = await cola.estado(1);
    expect(pendientes).toEqual([]);
    expect(avisos.map((a) => a.texto)).toEqual(["PED-0148 · Distribuidora Ozama: no se pudo registrar (Error " + status + "), avisa a tu transportista"]);
  });
});

describe("cola: textos de aviso", () => {
  it("un 400 que no es de la hora no dice que pasó demasiado tiempo", async () => {
    const enviar = vi.fn((p: Pendiente) => { void p; return Promise.reject(new ErrorApi(400, "Datos inválidos")); });
    const cola = crearCola(almacenEnMemoria(), enviar);
    await cola.encolar(entrega());
    await cola.sincronizar(1);
    expect((await cola.estado(1)).avisos[0].texto).toBe("PED-0148 · Distribuidora Ozama: no se pudo registrar (Error 400), avisa a tu transportista");
  });
});

describe("cola: envío real de la recogida (RF-07.7)", () => {
  it("manda el conteo y la hora; una recogida de una versión anterior (sin cuerpo) sale solo con la hora", async () => {
    const mock = simularApi({ "POST /pedidos/148/recogida": { status: 204 }, "POST /pedidos/149/recogida": { status: 204 } });
    const cola = crearCola(almacenEnMemoria());
    await cola.encolar({ ...recogida(1, 148), cuerpo: { bultos: 3, nota: "Falta una" } });
    await cola.encolar(recogida(1, 149));
    expect(await cola.sincronizar(1)).toBe("listo");
    expect(cuerpos(mock, "/pedidos/148/recogida")).toEqual([{ bultos: "3", nota: "Falta una", hechaEn: base.hechaEn }]);
    expect(cuerpos(mock, "/pedidos/149/recogida")).toEqual([{ hechaEn: base.hechaEn }]);
  });
});
