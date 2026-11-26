import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConSesion, montarSinSesion } from "../../test/montar";

describe("Landing", () => {
  it("sin sesión muestra el contenido y no redirige", () => {
    const router = montarSinSesion("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Comparte el camión");
    expect(router.state.location.pathname).toBe("/");
  });

  it("'Crear cuenta' lleva a /registro", async () => {
    const router = montarSinSesion("/");
    await userEvent.click(screen.getAllByRole("link", { name: "Crear cuenta" })[0]);
    expect(router.state.location.pathname).toBe("/registro");
  });

  it("'Iniciar sesión' lleva a /login", async () => {
    const router = montarSinSesion("/");
    await userEvent.click(screen.getByRole("link", { name: "Iniciar sesión" }));
    expect(router.state.location.pathname).toBe("/login");
  });

  it("con sesión, / redirige al panel del rol", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/");
    expect(router.state.location.pathname).toBe("/conductor");
  });
});
