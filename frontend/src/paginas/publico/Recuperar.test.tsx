import { describe, expect, it } from "vitest";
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

  it("recuperar muestra la confirmación aunque el servidor falle", async () => {
    simularApi({});
    montarSinSesion("/recuperar");
    await userEvent.type(screen.getByLabelText("Correo"), "a@b.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByText("Solicitud recibida")).toBeTruthy();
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

  it("contraseña < 8 caracteres se valida antes de enviar", async () => {
    const mock = simularApi({});
    montarSinSesion("/restablecer?token=abc");
    await restablecer("corta", "corta");
    expect(await screen.findByText("La contraseña debe tener al menos 8 caracteres")).toBeTruthy();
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
