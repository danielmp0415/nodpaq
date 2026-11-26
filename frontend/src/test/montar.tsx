import { expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PerfilDTO, Rol } from "../api/tipos";
import { ToastProvider } from "../componentes/Toast";
import { rutas } from "../rutas";
import { SesionProvider } from "../sesion/sesion";
import { conSesion } from "./fetch";

// Monta en `ruta` con token guardado; RutaProtegida espera a que se restaure la sesión.
export async function montarConSesion(rol: Rol, ruta: string, extra: Partial<PerfilDTO> = {}) {
  const fetchMock = conSesion(rol, extra);
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>);
  await waitFor(() => expect(screen.queryByText("Cargando…")).toBeNull());
  return { router, fetchMock };
}

export function montarSinSesion(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>);
  return router;
}
