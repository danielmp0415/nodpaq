import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { rutas } from "../rutas";
import { SesionProvider } from "../sesion/sesion";
import { jwtFalso, perfilFalso } from "../test/fetch";
import { montarConSesion, montarSinSesion } from "../test/montar";

describe("RutaProtegida", () => {
  it("sin sesión redirige a /login", () => {
    const router = montarSinSesion("/empresa");
    expect(router.state.location.pathname).toBe("/login");
    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });

  it("CONDUCTOR en /transportista/flota va a /conductor", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/transportista/flota");
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
  });

  it("CLIENTE en /empresa/sucursales va a /empresa", async () => {
    const { router } = await montarConSesion("CLIENTE", "/empresa/sucursales");
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa"));
  });

  it("ADMIN_CLIENTE entra a /empresa/sucursales", async () => {
    const { router } = await montarConSesion("ADMIN_CLIENTE", "/empresa/sucursales");
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/sucursales"));
  });

  it("con sesión, / lleva al panel del rol", async () => {
    const { router } = await montarConSesion("ADMIN_PLATAFORMA", "/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/plataforma"));
  });

  it("ruta inexistente muestra la página 404 (E1)", () => {
    montarSinSesion("/no-existe");
    expect(screen.getByText("Esta ruta no lleva a ninguna parte")).toBeTruthy();
  });

  it("con token guardado y /perfil lento no redirige a /login y muestra la página al llegar", async () => {
    localStorage.setItem("token", jwtFalso("ADMIN_PLATAFORMA"));
    let responder: (r: Response) => void = () => undefined;
    // /perfil es el lento; el panel de plataforma pide además sus propios datos.
    const panel = { pedidosActivos: 0, enRuta: 0, rutasHoy: 0, enCursoHoy: 0, programadasHoy: 0, ocupacionPromedio: 0, transportistasPendientes: 0, pendienteMasAntiguo: null, incidenciasAbiertas: 0, ultimaIncidencia: null, ahorroTotal: 0, rutasDeHoy: [] };
    const cuerpo = (url: string) => (url.endsWith("/panel/plataforma") ? panel : url.endsWith("/evolucion") ? { meses: [], transportistas: [] } : []);
    const otros = (url: string) => Promise.resolve(new Response(JSON.stringify(cuerpo(url)), { status: 200 }));
    vi.stubGlobal("fetch", vi.fn((url: string) => (url.endsWith("/perfil") ? new Promise<Response>((r) => { responder = r; }) : otros(url))));
    const router = createMemoryRouter(rutas, { initialEntries: ["/plataforma"] });
    render(<SesionProvider><RouterProvider router={router} /></SesionProvider>);
    expect(screen.getByText("Cargando…")).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/plataforma"));
    await act(() => { responder(new Response(JSON.stringify(perfilFalso("ADMIN_PLATAFORMA")), { status: 200 })); return Promise.resolve(); });
    expect(await screen.findByRole("heading", { name: "Panel" })).toBeTruthy();
  });

  it("token inválido: termina de cargar y va a /login", async () => {
    localStorage.setItem("token", jwtFalso("CONDUCTOR"));
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 500 }))));
    const router = createMemoryRouter(rutas, { initialEntries: ["/conductor"] });
    render(<SesionProvider><RouterProvider router={router} /></SesionProvider>);
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });

  it("token malformado: termina en /login con aviso, sin quedarse cargando", async () => {
    localStorage.setItem("token", "basura");
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify(perfilFalso("CONDUCTOR")), { status: 200 }))));
    const router = createMemoryRouter(rutas, { initialEntries: ["/conductor"] });
    render(<SesionProvider><RouterProvider router={router} /></SesionProvider>);
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
