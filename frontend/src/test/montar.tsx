import { StrictMode } from "react";
import { expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type InitialEntry, type RouteObject } from "react-router";
import type { PerfilDTO, Rol } from "../api/tipos";
import { ToastProvider } from "../componentes/Toast";
import { rutas } from "../rutas";
import { SesionProvider } from "../sesion/sesion";
import { conSesion, perfilFalso, simularApi } from "./fetch";

// Las páginas diferidas se cargan de antemano: así el primer render ya las muestra, como antes del `lazy`.
async function cargarDiferidas(lista: RouteObject[]): Promise<void> {
  await Promise.all(lista.map(async (r) => {
    if (typeof r.lazy === "function") Object.assign(r, await r.lazy(), { lazy: undefined });
    await cargarDiferidas(r.children ?? []);
  }));
}
await cargarDiferidas(rutas);

// Monta en `ruta` con sesión; RutaProtegida espera a que se restaure la sesión.
export async function montarConSesion(rol: Rol, ruta: string, extra: Partial<PerfilDTO> = {}) {
  const fetchMock = conSesion(rol, extra);
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>);
  // 5 s: las páginas que se bajan al entrar (rutas.tsx) tardan más de 1 s en importarse con la máquina cargada.
  await waitFor(() => expect(screen.queryByText("Cargando…")).toBeNull(), { timeout: 5000 });
  return { router, fetchMock };
}

export function montarSinSesion(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>);
  return router;
}

// Como montarConSesion, pero con más rutas de API simuladas desde el primer render.
// `estricto`: dentro de <StrictMode>, como main.tsx (los efectos corren dos veces).
type Montaje = { rol: Rol; ruta: InitialEntry; api?: Parameters<typeof simularApi>[0]; perfil?: Partial<PerfilDTO>; estricto?: boolean };
export function montarConApi({ rol, ruta, api = {}, perfil = {}, estricto = false }: Montaje) {
  localStorage.setItem("rol", rol);
  const fetchMock = simularApi({ "GET /perfil": { cuerpo: perfilFalso(rol, perfil) }, ...api });
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const app = <SesionProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></SesionProvider>;
  render(estricto ? <StrictMode>{app}</StrictMode> : app);
  return { router, fetchMock };
}
