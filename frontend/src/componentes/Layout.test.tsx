import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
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
    expect(localStorage.getItem("token")).toBeNull();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("ADMIN_TRANSPORTISTA pendiente ve la franja de aprobación", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista", {
      organizacion: { tipo: "TRANSPORTISTA", id: 2, nombre: "Trans", rnc: "2", contacto: null, correo: null, estado: "PENDIENTE" },
    });
    expect(screen.getByText(/pendiente de aprobación/)).toBeTruthy();
  });

  it("el CONDUCTOR usa el layout .movil y los demás no", async () => {
    await montarConSesion("CONDUCTOR", "/conductor/perfil");
    expect(document.querySelector("[class*=movil]")).not.toBeNull();
  });

  it("un rol de escritorio no lleva la clase .movil", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista");
    expect(document.querySelector("[class*=movil]")).toBeNull();
  });

  it("sin estado pendiente no hay franja", async () => {
    await montarConSesion("ADMIN_TRANSPORTISTA", "/transportista");
    expect(screen.queryByText(/pendiente de aprobación/)).toBeNull();
  });
});
