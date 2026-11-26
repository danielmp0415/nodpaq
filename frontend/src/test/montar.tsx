import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PerfilDTO, Rol } from "../api/tipos";
import { ToastProvider } from "../componentes/Toast";
import { rutas } from "../rutas";
import { SesionProvider } from "../sesion/sesion";
import { conSesion } from "./fetch";

// Restaura la sesión (async) estando en /login y recién entonces navega a `ruta`.
export async function montarConSesion(rol: Rol, ruta: string, extra: Partial<PerfilDTO> = {}) {
  const fetchMock = conSesion(rol, extra);
  const router = createMemoryRouter(rutas, { initialEntries: ["/login"] });
  render(<SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(() => router.navigate(ruta));
  return { router, fetchMock };
}

export function montarSinSesion(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<SesionProvider><RouterProvider router={router} /></SesionProvider>);
  return router;
}
