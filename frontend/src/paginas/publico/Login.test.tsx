import { describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos, jwtFalso, perfilFalso, simularApi } from "../../test/fetch";
import { montarConSesion, montarSinSesion } from "../../test/montar";
import type { Rol } from "../../api/tipos";

async function iniciar(correo = "a@b.com") {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Correo o usuario"), correo);
  await u.type(screen.getByLabelText("Contraseña"), "secreta123");
  await u.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  return u;
}


describe("Login", () => {
  it("login correcto de empresa navega al panel de empresa", async () => {
    simularApi({
      "POST /auth/login": { cuerpo: { token: jwtFalso("ADMIN_CLIENTE"), rol: "ADMIN_CLIENTE" } },
      "GET /perfil": { cuerpo: perfilFalso("ADMIN_CLIENTE") },
    });
    const router = montarSinSesion("/login");
    await iniciar();
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa"));
  });

  it("Mostrar contraseña alterna el campo entre oculto y visible", async () => {
    montarSinSesion("/login");
    const campo = screen.getByLabelText<HTMLInputElement>("Contraseña");
    expect(campo.type).toBe("password");
    await userEvent.click(screen.getByLabelText("Mostrar contraseña"));
    expect(campo.type).toBe("text");
    await userEvent.click(screen.getByLabelText("Mostrar contraseña"));
    expect(campo.type).toBe("password");
  });

  it("el logo lleva a la página principal", async () => {
    simularApi({});
    const router = montarSinSesion("/login");
    await userEvent.click(screen.getByRole("link", { name: "FullRoad" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("correo y contraseña son obligatorios", () => {
    montarSinSesion("/login");
    expect(screen.getByLabelText<HTMLInputElement>("Correo o usuario").required).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Contraseña").required).toBe(true);
  });

  it("login 401 muestra 'Credenciales inválidas' y conserva el correo", async () => {
    simularApi({ "POST /auth/login": { status: 401, cuerpo: { error: "Credenciales inválidas" } } });
    montarSinSesion("/login");
    await iniciar("x@y.com");
    expect(await screen.findByText("Credenciales inválidas")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Correo o usuario").value).toBe("x@y.com");
  });

  it.each([["CONDUCTOR", "/conductor"], ["ADMIN_PLATAFORMA", "/plataforma"], ["CLIENTE", "/empresa"]] as [Rol, string][])(
    "login de %s navega a %s", async (rol, destino) => {
      simularApi({
        "POST /auth/login": { cuerpo: { token: jwtFalso(rol), rol } },
        "GET /perfil": { cuerpo: perfilFalso(rol) },
      });
      const router = montarSinSesion("/login");
      await iniciar();
      await waitFor(() => expect(router.state.location.pathname).toBe(destino));
    });

  it("muestra el aviso de sesión expirada", async () => {
    localStorage.setItem("token", jwtFalso("CLIENTE"));
    simularApi({ "GET /perfil": { status: 401, cuerpo: { error: "x" } } });
    montarSinSesion("/login");
    expect(await screen.findByText("Tu sesión expiró, vuelve a iniciar sesión")).toBeTruthy();
  });

  it("con sesión activa, /login redirige al panel", async () => {
    const { router } = await montarConSesion("CONDUCTOR", "/login");
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
  });

  it("Cerrar sesión no borra el dispositivo", async () => {
    localStorage.setItem("dispositivo", "disp-1");
    await montarConSesion("CONDUCTOR", "/conductor");
    await userEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(localStorage.getItem("dispositivo")).toBe("disp-1");
  });
});

describe("Verificación en dos pasos", () => {
  const rutas = (extra = {}) => ({
    "POST /auth/login": { cuerpo: { requiereCodigo: true, desafio: "d1" } },
    "POST /auth/verificar-codigo": { cuerpo: { token: jwtFalso("CONDUCTOR"), rol: "CONDUCTOR", dispositivo: "disp-9" } },
    "POST /auth/reenviar-codigo": { status: 204 },
    "GET /perfil": { cuerpo: perfilFalso("CONDUCTOR") },
    ...extra,
  });
  const casillas = () => screen.getAllByRole<HTMLInputElement>("textbox");

  it("pasa a la pantalla del código con el correo enmascarado; código correcto entra al panel", async () => {
    const mock = simularApi(rutas());
    const router = montarSinSesion("/login");
    const u = await iniciar("omar@dominio.do");
    expect(await screen.findByText(/o••••••@dominio\.do/)).toBeTruthy();
    expect(router.state.location.pathname).toBe("/login/codigo");
    await u.click(casillas()[0]);
    await u.keyboard("482917");
    await u.click(screen.getByRole("button", { name: "Verificar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    expect(cuerpos(mock, "/auth/verificar-codigo")[0]).toEqual({ desafio: "d1", codigo: "482917" });
  });

  it("código 401 muestra 'Código inválido o vencido' y limpia las casillas", async () => {
    simularApi(rutas({ "POST /auth/verificar-codigo": { status: 401, cuerpo: { error: "Código inválido o vencido" } } }));
    montarSinSesion("/login");
    const u = await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    await u.click(casillas()[0]);
    await u.keyboard("111111");
    await u.click(screen.getByRole("button", { name: "Verificar" }));
    expect(await screen.findByText("Código inválido o vencido")).toBeTruthy();
    expect(casillas().every((i) => i.value === "")).toBe(true);
  });

  it("sobrescribir una casilla llena cambia solo ese dígito", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    await userEvent.click(casillas()[0]);
    await userEvent.paste("482917");
    await userEvent.type(casillas()[1], "5");
    expect(casillas().map((i) => i.value).join("")).toBe("452917");
  });

  it("un autocompletado con varios dígitos en una casilla se reparte en las seis", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    fireEvent.change(casillas()[0], { target: { value: "482917" } });
    expect(casillas().map((i) => i.value).join("")).toBe("482917");
    expect(screen.getByRole("group", { name: "Código de verificación" })).toBeTruthy();
  });

  it("entrando con el nombre de usuario no lo muestra como si fuera el correo", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    await iniciar("jperez");
    expect(await screen.findByText(/6 dígitos a tu correo\./)).toBeTruthy();
  });

  it("reenvío exitoso avisa 'Te enviamos un código nuevo'", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    simularApi(rutas());
    montarSinSesion("/login");
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.type(screen.getByLabelText("Correo o usuario"), "a@b.com");
    await u.type(screen.getByLabelText("Contraseña"), "secreta123");
    await u.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    const boton = await screen.findByRole<HTMLButtonElement>("button", { name: "Reenviar código" });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await u.click(boton);
    expect((await screen.findByRole("status")).textContent).toBe("Te enviamos un código nuevo");
  });

  it("pegar '482917' llena las seis casillas", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    const u = await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    await u.click(casillas()[0]);
    await u.paste("482917");
    expect(casillas().map((i) => i.value).join("")).toBe("482917");
  });

  it("con Recordar marcado guarda el dispositivo y el siguiente login lo envía", async () => {
    const mock = simularApi(rutas());
    const router = montarSinSesion("/login");
    const u = await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    await u.click(casillas()[0]);
    await u.keyboard("482917");
    await u.click(screen.getByLabelText("Recordar este dispositivo durante 30 días"));
    await u.click(screen.getByRole("button", { name: "Verificar" }));
    await waitFor(() => expect(localStorage.getItem("dispositivo")).toBe("disp-9"));
    expect(cuerpos(mock, "/auth/verificar-codigo")[0]).toMatchObject({ recordar: true });
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
  });

  it("el login envía el dispositivo guardado", async () => {
    localStorage.setItem("dispositivo", "disp-1");
    const mock = simularApi(rutas());
    montarSinSesion("/login");
    await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    expect(cuerpos(mock, "/auth/login")[0]).toMatchObject({ dispositivo: "disp-1" });
  });

  it("Reenviar código llama a /auth/reenviar-codigo y se desactiva 30 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); // antes de montar: el temporizador de 30 s es el falso
    const mock = simularApi(rutas());
    montarSinSesion("/login");
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.type(screen.getByLabelText("Correo o usuario"), "a@b.com");
    await u.type(screen.getByLabelText("Contraseña"), "secreta123");
    await u.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    const boton = await screen.findByRole<HTMLButtonElement>("button", { name: "Reenviar código" });
    expect(boton.disabled).toBe(true); // recién enviado
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(boton.disabled).toBe(false);
    await u.click(boton);
    expect(cuerpos(mock, "/auth/reenviar-codigo")).toEqual([{ desafio: "d1" }]);
    expect(boton.disabled).toBe(true);
    vi.useRealTimers();
  });

  it("si el reenvío falla se muestra el error y el botón se libera", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    simularApi(rutas({ "POST /auth/reenviar-codigo": { status: 429, cuerpo: { error: "Demasiados intentos" } } }));
    montarSinSesion("/login");
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.type(screen.getByLabelText("Correo o usuario"), "a@b.com");
    await u.type(screen.getByLabelText("Contraseña"), "secreta123");
    await u.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    const boton = await screen.findByRole<HTMLButtonElement>("button", { name: "Reenviar código" });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await u.click(boton);
    expect(await screen.findByText("Demasiados intentos")).toBeTruthy();
    expect(boton.disabled).toBe(false);
    vi.useRealTimers();
  });

  it("/login/codigo sin desafío redirige a /login", () => {
    const router = montarSinSesion("/login/codigo");
    expect(router.state.location.pathname).toBe("/login");
  });

  it("tras cerrar sesión, /login/codigo ya no conserva el desafío", async () => {
    simularApi(rutas());
    const router = montarSinSesion("/login");
    const u = await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    await u.click(casillas()[0]);
    await u.keyboard("482917");
    await u.click(screen.getByRole("button", { name: "Verificar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/conductor"));
    await u.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    await act(async () => { await router.navigate("/login/codigo"); });
    expect(router.state.location.pathname).toBe("/login");
  });

  it("la primera casilla del código recibe el foco", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    expect(document.activeElement).toBe(casillas()[0]);
  });

  it("tras recargar en /login/codigo el desafío se pierde y vuelve a /login", async () => {
    simularApi(rutas());
    montarSinSesion("/login");
    await iniciar();
    await screen.findByText(/código de 6 dígitos/);
    cleanup(); // equivale a recargar: el estado en memoria desaparece
    const router = montarSinSesion("/login/codigo");
    expect(router.state.location.pathname).toBe("/login");
  });

  it("'Volver a iniciar sesión' regresa a /login", async () => {
    simularApi(rutas());
    const router = montarSinSesion("/login");
    const u = await iniciar();
    await u.click(await screen.findByRole("link", { name: "Volver a iniciar sesión" }));
    expect(router.state.location.pathname).toBe("/login");
  });
});
