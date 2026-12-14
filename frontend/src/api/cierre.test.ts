import { afterEach, describe, expect, it, vi } from "vitest";
import { simularApi } from "../test/fetch";
import { login, verificarCodigo } from "./auth";
import { cerrarEnServidor, completarCierre } from "./cierre";

const pendiente = () => localStorage.getItem("cierre-pendiente") !== null;
const rutasPedidas = (mock: ReturnType<typeof simularApi>) => mock.mock.calls.map(([url]) => new URL(url).pathname);
const SIN_RED = { "POST /auth/logout": { sinRed: true } };
function demora() {
  let resolve: () => void = () => undefined;
  return { promise: new Promise<void>((r) => { resolve = r; }), resolve: () => resolve() };
}
const entra = { cuerpo: { rol: "CLIENTE" } };

afterEach(() => vi.unstubAllGlobals());

describe("cierre de sesión en el servidor", () => {
  it("con conexión se completa y no queda pendiente", async () => {
    const mock = simularApi({ "POST /auth/logout": { status: 204 } });
    await cerrarEnServidor();
    expect(rutasPedidas(mock)).toEqual(["/auth/logout"]);
    expect(pendiente()).toBe(false);
  });

  it("sin conexión queda pendiente y se completa una sola vez al reintentar", async () => {
    simularApi(SIN_RED);
    await cerrarEnServidor();
    expect(pendiente()).toBe(true);
    const mock = simularApi({ "POST /auth/logout": { status: 204 } });
    await Promise.all([completarCierre(), completarCierre()]);
    expect(rutasPedidas(mock)).toEqual(["/auth/logout"]);
    expect(pendiente()).toBe(false);
  });

  it("sin nada pendiente no llama al servidor", async () => {
    const mock = simularApi({});
    await completarCierre();
    expect(mock).not.toHaveBeenCalled();
  });
});

describe("inicio de sesión con un cierre por hacer", () => {
  it("el login espera a que termine el cierre en curso: su respuesta no puede borrar la cookie nueva", async () => {
    const { promise: espera, resolve: responder } = demora();
    const mock = simularApi({ "POST /auth/logout": { status: 204, espera }, "POST /auth/login": entra });
    const cierre = cerrarEnServidor();
    const entrada = login("a@b.com", "x");
    await vi.waitFor(() => expect(mock).toHaveBeenCalled());
    expect(rutasPedidas(mock)).toEqual(["/auth/logout"]);
    responder();
    await Promise.all([cierre, entrada]);
    expect(rutasPedidas(mock)).toEqual(["/auth/logout", "/auth/login"]);
  });

  it("si el cierre falla pero el login entra, el cierre se descarta aunque vuelva la señal a mitad", async () => {
    const { promise: espera, resolve: responder } = demora();
    const mock = simularApi({ ...SIN_RED, "POST /auth/login": { ...entra, espera } });
    await cerrarEnServidor();
    const entrada = login("a@b.com", "x");
    await vi.waitFor(() => expect(rutasPedidas(mock)).toContain("/auth/login"));
    const alVolverLaSenal = completarCierre();
    responder();
    await Promise.all([entrada, alVolverLaSenal]);
    expect(rutasPedidas(mock)).toEqual(["/auth/logout", "/auth/logout", "/auth/login"]); // ninguno después del login
    expect(pendiente()).toBe(false);
  });
});

describe("cuándo se descarta el cierre pendiente", () => {
  it("un login que pide código no descarta el cierre; el código correcto sí", async () => {
    simularApi({ ...SIN_RED, "POST /auth/login": { cuerpo: { requiereCodigo: true, desafio: "d" } }, "POST /auth/verificar-codigo": entra });
    await cerrarEnServidor();
    await login("a@b.com", "x");
    expect(pendiente()).toBe(true);
    await verificarCodigo("d", "123456", false);
    expect(pendiente()).toBe(false);
  });
});
