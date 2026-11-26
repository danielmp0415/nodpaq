import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { montarConSesion, montarSinSesion } from "../test/montar";

describe("RutaProtegida", () => {
  it("sin sesión redirige a /login", () => {
    const router = montarSinSesion("/empresa");
    expect(router.state.location.pathname).toBe("/login");
    expect(screen.getByText("Iniciar sesión")).toBeTruthy();
  });

  it("CONDUCTOR en /transportista/flota va a /conductor", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/transportista/flota");
    expect(router.state.location.pathname).toBe("/conductor");
  });

  it("CLIENTE en /empresa/sucursales va a /empresa", async () => {
    const { router } = await montarConSesion("CLIENTE", "/empresa/sucursales");
    expect(router.state.location.pathname).toBe("/empresa");
  });

  it("ADMIN_CLIENTE entra a /empresa/sucursales", async () => {
    const { router } = await montarConSesion("ADMIN_CLIENTE", "/empresa/sucursales");
    expect(router.state.location.pathname).toBe("/empresa/sucursales");
  });

  it("con sesión, / lleva al panel del rol", async () => {
    const { router } = await montarConSesion("ADMIN_PLATAFORMA", "/");
    expect(router.state.location.pathname).toBe("/plataforma");
  });

  it("ruta inexistente muestra la página 404 (E1)", () => {
    montarSinSesion("/no-existe");
    expect(screen.getByText("Esta ruta no lleva a ninguna parte")).toBeTruthy();
  });
});
