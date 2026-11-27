import { describe, expect, it, vi } from "vitest";
import { api, ErrorApi } from "./cliente";
import { simularApi } from "../test/fetch";

describe("api", () => {
  it("fallo de red lanza ErrorApi 0 en español", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(api("/x")).rejects.toMatchObject({ status: 0, message: "No se pudo conectar con el servidor" });
  });

  it("envía el token y devuelve el JSON", async () => {
    localStorage.setItem("token", "abc");
    const mock = simularApi({ "POST /x": { cuerpo: { ok: 1 } } });
    expect(await api("/x", { metodo: "POST", cuerpo: { a: 1 } })).toEqual({ ok: 1 });
    const init = mock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer abc");
    expect(init.body).toBe('{"a":1}');
  });

  it("error del backend → ErrorApi con status y mensaje", async () => {
    simularApi({ "GET /x": { status: 409, cuerpo: { error: "Ya existe", detalles: [1] } } });
    await expect(api("/x")).rejects.toMatchObject({ status: 409, message: "Ya existe", detalles: [1] });
    await expect(api("/x")).rejects.toBeInstanceOf(ErrorApi);
  });

  it("401 con sesión → borra el token y emite sesion-expirada", async () => {
    localStorage.setItem("token", "abc");
    const alerta = vi.fn();
    window.addEventListener("sesion-expirada", alerta);
    try {
      simularApi({ "GET /x": { status: 401, cuerpo: { error: "Sesión inválida" } } });
      await expect(api("/x")).rejects.toMatchObject({ status: 401 });
      expect(localStorage.getItem("token")).toBeNull();
      expect(alerta).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener("sesion-expirada", alerta);
    }
  });

  it("401 aunque el usuario ya borró el token → emite sesion-expirada", async () => {
    localStorage.removeItem("token");
    const alerta = vi.fn();
    window.addEventListener("sesion-expirada", alerta);
    try {
      simularApi({ "GET /x": { status: 401, cuerpo: { error: "Sesión inválida" } } });
      await expect(api("/x")).rejects.toMatchObject({ status: 401 });
      expect(alerta).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener("sesion-expirada", alerta);
    }
  });

  it("si la petición tarda más de 60 s lanza ErrorApi 0 con aviso", async () => {
    // AbortSignal.timeout(60_000) rechaza el fetch con un TimeoutError; se simula sin esperar.
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new DOMException("timeout", "TimeoutError"))));
    await expect(api("/x")).rejects.toMatchObject({ status: 0, message: "El servidor tardó demasiado en responder" });
  });

  it("si vence el tiempo en un POST avisa que puede haberse guardado", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new DOMException("timeout", "TimeoutError"))));
    await expect(api("/x", { metodo: "POST", cuerpo: {} })).rejects.toMatchObject({
      status: 0, message: "El servidor tardó demasiado en responder. Puede que se haya guardado: revisa antes de reintentar.",
    });
  });

  it("401 con ignorar401 → lanza ErrorApi sin cerrar la sesión", async () => {
    localStorage.setItem("token", "abc");
    const alerta = vi.fn();
    window.addEventListener("sesion-expirada", alerta);
    try {
      simularApi({ "GET /x": { status: 401, cuerpo: { error: "Credenciales" } } });
      await expect(api("/x", { ignorar401: true })).rejects.toMatchObject({ status: 401, message: "Credenciales" });
      expect(localStorage.getItem("token")).toBe("abc");
      expect(alerta).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("sesion-expirada", alerta);
    }
  });

  it("204 → undefined", async () => {
    simularApi({ "PATCH /x": { status: 204 } });
    expect(await api("/x", { metodo: "PATCH" })).toBeUndefined();
  });

  it("error sin JSON → mensaje genérico", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("boom", { status: 500 })));
    await expect(api("/x")).rejects.toMatchObject({ status: 500, message: "Error 500" });
  });
});
