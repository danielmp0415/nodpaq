import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { simularApi } from "../../test/fetch";
import { montarSinSesion } from "../../test/montar";

async function restablecer(clave2 = "nueva12345", clave1 = "nueva12345") {
  await userEvent.type(screen.getByLabelText("Nueva contraseña"), clave1);
  await userEvent.type(screen.getByLabelText("Confirmar contraseña"), clave2);
  await userEvent.click(screen.getByRole("button", { name: "Restablecer contraseña" }));
}

describe("Recuperar y restablecer", () => {
  it("recuperar siempre muestra 'enlace enviado' (04c)", async () => {
    simularApi({ "POST /auth/recuperar": { status: 204 } });
    montarSinSesion("/recuperar");
    await userEvent.type(screen.getByLabelText("Correo"), "a@b.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByText("Solicitud recibida")).toBeTruthy();
  });

  it("si no hay conexión muestra el error en vez de 'Solicitud recibida'", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("fallo de red"))));
    montarSinSesion("/recuperar");
    await userEvent.type(screen.getByLabelText("Correo"), "a@b.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByText("No se pudo conectar con el servidor")).toBeTruthy();
    expect(screen.queryByText("Solicitud recibida")).toBeNull();
  });

  it("restablecer con token inválido muestra el error del backend", async () => {
    simularApi({ "POST /auth/restablecer": { status: 400, cuerpo: { error: "Enlace inválido o vencido" } } });
    montarSinSesion("/restablecer?token=abc");
    await restablecer();
    expect(await screen.findByText("Enlace inválido o vencido")).toBeTruthy();
  });

  it("restablecer correcto vuelve a /login", async () => {
    simularApi({ "POST /auth/restablecer": { status: 204 } });
    const router = montarSinSesion("/restablecer?token=abc");
    await restablecer();
    await screen.findByRole("button", { name: "Iniciar sesión" });
    expect(router.state.location.pathname).toBe("/login");
  });

  it("restablecer correcto avisa 'Contraseña actualizada' en /login", async () => {
    simularApi({ "POST /auth/restablecer": { status: 204 } });
    montarSinSesion("/restablecer?token=abc");
    await restablecer();
    expect((await screen.findByRole("status")).textContent).toBe("Contraseña actualizada");
  });

  it("los campos de restablecer son obligatorios", () => {
    montarSinSesion("/restablecer?token=abc");
    expect(screen.getByLabelText<HTMLInputElement>("Nueva contraseña").required).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Confirmar contraseña").required).toBe(true);
  });

  it("/restablecer sin token muestra enlace inválido y no el formulario", () => {
    montarSinSesion("/restablecer");
    expect(screen.getByText("El enlace no es válido o venció")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Solicitar un enlace nuevo" }).getAttribute("href")).toBe("/recuperar");
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
  });

  it("contraseña < 8 caracteres se valida antes de enviar", async () => {
    const mock = simularApi({});
    montarSinSesion("/restablecer?token=abc");
    await restablecer("corta", "corta");
    expect(await screen.findByText("La contraseña debe tener al menos 8 caracteres")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
  });

  it("contraseña de más de 72 caracteres se rechaza antes de enviar", async () => {
    const mock = simularApi({});
    montarSinSesion("/restablecer?token=abc");
    await restablecer("a".repeat(73), "a".repeat(73));
    expect(await screen.findByText("La contraseña no puede superar los 72 caracteres")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
  });

  it("las contraseñas deben coincidir", async () => {
    const mock = simularApi({});
    montarSinSesion("/restablecer?token=abc");
    await restablecer("otra123456");
    expect(await screen.findByText("Las contraseñas no coinciden")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
  });
});
