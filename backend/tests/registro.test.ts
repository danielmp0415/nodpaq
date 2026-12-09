import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { config } from "../src/config.js";
import { enviarCorreo } from "../src/lib/correo.js";
import { reiniciarAlertas, registrarError } from "../src/lib/registro.js";
import { crearUsuario } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn() }));

let log: MockInstance<typeof console.error>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(enviarCorreo).mockReset().mockResolvedValue(undefined);
  reiniciarAlertas();
});
afterEach(() => {
  config.alertasCorreo = false;
  vi.restoreAllMocks();
});

const linea = () => JSON.parse(String(log.mock.calls[0][0])) as Record<string, unknown>;

describe("registrarError", () => {
  it("escribe una línea JSON con la hora, el nivel, el mensaje y el error", () => {
    registrarError("No se pudo cobrar la factura 7", new Error("caída"));
    expect(log).toHaveBeenCalledTimes(1);
    expect(linea()).toMatchObject({ nivel: "error", mensaje: "No se pudo cobrar la factura 7", error: "caída" });
    expect(typeof linea().t).toBe("string");
  });

  it("fuera de producción no manda alertas", async () => {
    await crearUsuario("ADMIN_PLATAFORMA");
    registrarError("Falló algo", new Error("x"));
    await new Promise((r) => setTimeout(r, 50));
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("en producción avisa por correo a los admins de plataforma, una vez por hora por mensaje", async () => {
    config.alertasCorreo = true;
    await crearUsuario("ADMIN_PLATAFORMA");
    registrarError("No se pudo cerrar la ruta 3", new Error("bloqueo"));
    registrarError("No se pudo cerrar la ruta 3", new Error("bloqueo"));
    await vi.waitFor(() => expect(enviarCorreo).toHaveBeenCalledTimes(1));
    const correo = vi.mocked(enviarCorreo).mock.calls[0][0];
    expect(correo.asunto).toBe("[Carga Compartida] Error: No se pudo cerrar la ruta 3");
    expect(correo.texto).toContain("bloqueo");
  });

  it("si la alerta no se puede enviar, solo queda en el log (sin lanzar ni repetir)", async () => {
    config.alertasCorreo = true;
    await crearUsuario("ADMIN_PLATAFORMA");
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("SMTP caído"));
    registrarError("Falló algo", new Error("x"));
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(log.mock.calls[1][0]))).toMatchObject({ mensaje: "No se pudo enviar la alerta", error: "SMTP caído" });
  });
});
