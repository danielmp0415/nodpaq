import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { rutas } from "../../rutas";
import { SesionProvider } from "../../sesion/sesion";
import userEvent from "@testing-library/user-event";
import { act } from "@testing-library/react";
import { montarConSesion, montarSinSesion } from "../../test/montar";
import { simularObservador } from "../../test/observador";

describe("Landing", () => {
  it("el menú marca la sección que se está viendo y desliza la línea hasta su enlace", () => {
    const { mostrar } = simularObservador();
    montarSinSesion("/");
    const indicador = () => document.querySelector<HTMLElement>("[class*=indicador]")!;
    expect(indicador().style.opacity).toBe("0");
    act(() => mostrar(document.getElementById("para-quien")!));
    expect(screen.getByRole("link", { name: "Para quién" }).getAttribute("aria-current")).toBe("location");
    expect(screen.getByRole("link", { name: "Cómo funciona" }).getAttribute("aria-current")).toBeNull();
    expect(indicador().style.width).toBe("0px");
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(indicador().style.opacity).toBe("");
  });

  it("los botones amarillos llevan la flecha sin cambiar su nombre", () => {
    montarSinSesion("/");
    const botones = screen.getAllByRole("link", { name: /^Crear cuenta/ });
    expect(botones.length).toBeGreaterThanOrEqual(2);
    botones.forEach((b) => expect(b.querySelector("svg")).not.toBeNull());
  });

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

  it("en preguntas frecuentes, abrir una cierra la que estaba abierta", async () => {
    montarSinSesion("/");
    const primera = screen.getByRole("button", { name: "¿Cómo se calcula lo que pago?" });
    const tercera = screen.getByRole("button", { name: "¿Puedo cancelar un pedido?" });
    await userEvent.click(primera);
    expect(primera.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(tercera);
    expect(primera.getAttribute("aria-expanded")).toBe("false");
    expect(tercera.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(tercera);
    expect(tercera.getAttribute("aria-expanded")).toBe("false");
  });

  it("con sesión, / redirige al panel del rol", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
  });

  it("mientras carga la sesión muestra 'Cargando…' y no la landing", () => {
    localStorage.setItem("rol", "CONDUCTOR");
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    const router = createMemoryRouter(rutas, { initialEntries: ["/"] });
    render(<SesionProvider><RouterProvider router={router} /></SesionProvider>);
    expect(screen.getByText("Cargando…")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });
});
