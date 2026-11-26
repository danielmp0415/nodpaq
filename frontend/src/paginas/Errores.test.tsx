import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ErrorAlCargar, ErrorGeneral, NoEncontrada, SinAcceso } from "./Errores";

describe("Errores", () => {
  it("NoEncontrada (E1) ofrece inicio y volver atrás", async () => {
    const router = createMemoryRouter([{ path: "/", element: <p>inicio</p> }, { path: "*", element: <NoEncontrada /> }], { initialEntries: ["/", "/x"], initialIndex: 1 });
    render(<RouterProvider router={router} />);
    expect(screen.getByText("404")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir al inicio" }).getAttribute("href")).toBe("/");
    await userEvent.click(screen.getByRole("button", { name: "Volver atrás" }));
    expect(await screen.findByText("inicio")).toBeTruthy();
  });

  it("SinAcceso (E3) y ErrorGeneral (E0/E2)", () => {
    const router = createMemoryRouter([{ path: "/a", element: <SinAcceso /> }, { path: "/b", element: <ErrorGeneral /> }], { initialEntries: ["/a"] });
    render(<RouterProvider router={router} />);
    expect(screen.getByText("No tienes acceso a esta página")).toBeTruthy();
  });

  it("ErrorGeneral se muestra como errorElement cuando una ruta falla", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Rota = () => { throw new Error("boom"); };
    const router = createMemoryRouter([{ path: "/", element: <Rota />, errorElement: <ErrorGeneral /> }]);
    render(<RouterProvider router={router} />);
    expect(screen.getByText("Ocurrió un error inesperado")).toBeTruthy();
  });

  it("ErrorAlCargar (E5) muestra el mensaje y reintenta", async () => {
    const reintentar = vi.fn();
    render(<ErrorAlCargar mensaje="Sin conexión" reintentar={reintentar} />);
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reintentar).toHaveBeenCalled();
  });
});
