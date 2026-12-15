import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ErrorAlCargar, ErrorGeneral, NoEncontrada, SinAcceso } from "./Errores";
import { olvidarReportes } from "../lib/reportarError";
import { cuerpos, simularApi } from "../test/fetch";

describe("Errores", () => {
  it("NoEncontrada (E1) ofrece inicio y volver atrás", async () => {
    const router = createMemoryRouter([{ path: "/", element: <p>inicio</p> }, { path: "*", element: <NoEncontrada /> }], { initialEntries: ["/", "/x"], initialIndex: 1 });
    render(<RouterProvider router={router} />);
    expect(screen.getByText("404")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir al inicio" }).getAttribute("href")).toBe("/");
    await userEvent.click(screen.getByRole("button", { name: "Volver atrás" }));
    expect(await screen.findByText("inicio")).toBeTruthy();
  });

  it("ErrorGeneral reporta al backend la página que se rompió al dibujarse; un 404 del router no", async () => {
    olvidarReportes();
    const api = simularApi({ "POST /errores-cliente": { status: 204 } });
    const Rota = () => { throw new Error("no hay datos"); };
    vi.spyOn(console, "error").mockImplementation(() => undefined); // React y el router avisan en la consola
    const router = createMemoryRouter([{ errorElement: <ErrorGeneral />, children: [{ path: "/rota", element: <Rota /> }] }], { initialEntries: ["/rota"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Ocurrió un error inesperado")).toBeTruthy();
    expect(cuerpos(api, "/errores-cliente")).toEqual([expect.objectContaining({ tipo: "render", mensaje: "Error: no hay datos" })]);
    cleanup();
    const sinRuta = createMemoryRouter([{ errorElement: <ErrorGeneral />, children: [{ path: "/a", element: <p>a</p> }] }], { initialEntries: ["/otra"] });
    render(<RouterProvider router={sinRuta} />);
    expect(await screen.findByText("Ocurrió un error inesperado")).toBeTruthy();
    expect(cuerpos(api, "/errores-cliente")).toHaveLength(1);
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
