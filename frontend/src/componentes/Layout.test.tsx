import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Rol } from "../api/tipos";
import { montarConSesion } from "../test/montar";
import { MENUS } from "./Layout";

describe("Layout", () => {
  it.each(Object.keys(MENUS) as Rol[])("Layout de %s muestra exactamente los enlaces de su menú", async (rol) => {
    await montarConSesion(rol, MENUS[rol][0]?.a ?? "/");
    const enlaces = within(screen.getByRole("navigation")).getAllByRole("link");
    expect(enlaces.map((e) => [e.textContent, e.getAttribute("href")])).toEqual(MENUS[rol].map((m) => [m.texto, m.a]));
  });

  it.each([
    ["ADMIN_PLATAFORMA", "/plataforma/pedidos/12", "Pedidos"],
    ["ADMIN_TRANSPORTISTA", "/transportista/rutas/5", "Rutas"],
    ["CONDUCTOR", "/conductor/rutas", "Mis rutas"],
  ] as const)("en %s %s resalta '%s' y no el primer ítem (Panel / Ruta de hoy)", async (rol, ruta, activo) => {
    const inactivo = MENUS[rol][0].texto;
    await montarConSesion(rol, ruta);
    const menu = within(screen.getByRole("navigation"));
    expect(menu.getByRole("link", { name: activo }).getAttribute("aria-current")).toBe("page");
    expect(menu.getByRole("link", { name: inactivo }).getAttribute("aria-current")).toBeNull();
  });

  it("en Nuevo pedido solo se resalta 'Nuevo pedido', no también 'Pedidos'", async () => {
    await montarConSesion("ADMIN_CLIENTE", "/empresa/pedidos/nuevo");
    const menu = screen.getAllByRole("navigation")[0]; // la página trae además sus migas
    const actuales = within(menu).getAllByRole("link").filter((e) => e.getAttribute("aria-current"));
    expect(actuales.map((e) => e.textContent)).toEqual(["Nuevo pedido"]);
  });

  it("el Panel se resalta solo en su ruta exacta", async () => {
    await montarConSesion("ADMIN_PLATAFORMA", "/plataforma");
    expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Panel" }).getAttribute("aria-current")).toBe("page");
  });

  it("muestra nombre, organización y sucursal del CLIENTE", async () => {
    await montarConSesion("CLIENTE", "/empresa", {
      nombre: "Ana", organizacion: { tipo: "EMPRESA", id: 1, nombre: "Ozama", rnc: "1", contacto: null, correo: null, estado: "ACTIVA" },
      sucursal: { id: 1, nombre: "Santiago" },
    });
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Ozama · Santiago")).toBeTruthy();
  });

  it("Cerrar sesión limpia la sesión", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/conductor");
    await userEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(localStorage.getItem("rol")).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  });

  it("ADMIN_TRANSPORTISTA pendiente ve la franja de aprobación", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista", {
      organizacion: { tipo: "TRANSPORTISTA", id: 2, nombre: "Trans", rnc: "2", contacto: null, correo: null, estado: "PENDIENTE" },
    });
    expect(screen.getByText(/pendiente de aprobación/)).toBeTruthy();
  });

  it("el CONDUCTOR no tiene botón de menú: en el teléfono ve su menú siempre", async () => {
    await montarConSesion("CONDUCTOR", "/conductor/perfil");
    expect(screen.queryByRole("button", { name: "Menú" })).toBeNull();
  });

  it("el botón Menú abre el menú y elegir una página lo cierra", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista");
    const boton = screen.getByRole("button", { name: "Menú" });
    expect(boton.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(boton);
    expect(boton.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("link", { name: "Flota" }));
    expect(boton.getAttribute("aria-expanded")).toBe("false");
  });

  it("sin estado pendiente no hay franja", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista");
    expect(screen.queryByText(/pendiente de aprobación/)).toBeNull();
  });

  it("ir a otra pantalla desde el menú usa una transición de vista (solo cambia el contenido)", async () => {
    const transicion = vi.fn((cambiar: () => void) => {
      cambiar();
      const listo = Promise.resolve();
      return { finished: listo, ready: listo, updateCallbackDone: listo, skipTransition: () => undefined };
    });
    Object.defineProperty(document, "startViewTransition", { value: transicion, configurable: true });
    try {
      await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista");
      await userEvent.click(within(screen.getByRole("navigation")).getByRole("link", { name: "Flota" }));
      await waitFor(() => expect(transicion).toHaveBeenCalled());
      await waitFor(() => expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Flota" }).getAttribute("aria-current")).toBe("page"));
    } finally {
      delete (document as { startViewTransition?: unknown }).startViewTransition;
    }
  });
});
