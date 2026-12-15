import { useEffect } from "react";
import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { panelDeRol, SesionProvider, useSesion } from "./sesion";
import { conSesion, perfilFalso, simularApi } from "../test/fetch";

function Sonda() {
  const { usuario, aviso, iniciar, cerrar, renombrar } = useSesion();
  return (
    <div>
      <p>{usuario ? `${usuario.rol}|${usuario.nombre}|${usuario.organizacion}|${usuario.sucursal}|${usuario.estadoTransportista}` : "anonimo"}</p>
      <p>{aviso ?? "sin aviso"}</p>
      <button onClick={() => void iniciar()}>entrar</button>
      <button onClick={cerrar}>salir</button>
      <button onClick={() => renombrar("Nuevo")}>renombrar</button>
    </div>
  );
}
const usuarioGuardado = (o: object) => ({ id: 1, rol: "CONDUCTOR", nombre: "Juan", organizacion: null, sucursal: null, estadoTransportista: null, ...o });
const SIN_RESTAURAR = "No se pudo restaurar la sesión: recarga la página o vuelve a iniciar sesión";
const rutasPedidas = (mock: ReturnType<typeof simularApi>) => mock.mock.calls.map(([url]) => new URL(url).pathname);
const montar = () => render(<SesionProvider><Sonda /></SesionProvider>);

describe("sesión", () => {
  it("panelDeRol", () => {
    expect(panelDeRol("ADMIN_CLIENTE")).toBe("/empresa");
    expect(panelDeRol("CLIENTE")).toBe("/empresa");
    expect(panelDeRol("ADMIN_TRANSPORTISTA")).toBe("/transportista");
    expect(panelDeRol("CONDUCTOR")).toBe("/conductor");
    expect(panelDeRol("ADMIN_PLATAFORMA")).toBe("/plataforma");
  });

  it("restaura la sesión con la cookie", async () => {
    conSesion("ADMIN_TRANSPORTISTA", {
      organizacion: { tipo: "TRANSPORTISTA", id: 1, nombre: "TransRD", rnc: "1", contacto: null, correo: null, estado: "PENDIENTE" },
    });
    montar();
    expect(await screen.findByText("ADMIN_TRANSPORTISTA|Usuario de prueba|TransRD|null|PENDIENTE")).toBeTruthy();
  });

  it("sin rol guardado no pregunta al servidor y borra lo que dejó la versión anterior", () => {
    for (const clave of ["token", "dispositivo", "perfil", "usuario", "rutas-conductor"]) localStorage.setItem(clave, "x");
    const mock = simularApi({});
    montar();
    expect(screen.getByText("anonimo")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("el rol lo dice el backend, no lo que haya en localStorage", async () => {
    localStorage.setItem("rol", "ADMIN_PLATAFORMA");
    simularApi({ "GET /perfil": { cuerpo: perfilFalso("CLIENTE") } });
    montar();
    expect(await screen.findByText(/^CLIENTE/)).toBeTruthy();
    expect(localStorage.getItem("rol")).toBe("CLIENTE");
  });

  it.each([["500", { status: 500 }], ["sin red", { sinRed: true }]])("restaurar con /perfil %s: avisa sin cerrar la sesión, y al recargar entra", async (_, fallo) => {
    localStorage.setItem("rol", "CLIENTE");
    const mock = simularApi({ "GET /perfil": fallo });
    const { unmount } = montar();
    expect(await screen.findByText(SIN_RESTAURAR)).toBeTruthy();
    expect(screen.getByText("anonimo")).toBeTruthy();
    expect(rutasPedidas(mock)).not.toContain("/auth/logout");
    unmount();
    simularApi({ "GET /perfil": { cuerpo: perfilFalso("CLIENTE") } });
    montar();
    expect(await screen.findByText(/^CLIENTE/)).toBeTruthy();
  });

  it("restaurar con 401: sesión expirada, borra los datos locales", async () => {
    localStorage.setItem("rol", "CONDUCTOR");
    localStorage.setItem("usuario", JSON.stringify(usuarioGuardado({})));
    localStorage.setItem("rutas-conductor", "{}");
    simularApi({ "GET /perfil": { status: 401 } });
    montar();
    expect(await screen.findByText("Tu sesión expiró, vuelve a iniciar sesión")).toBeTruthy();
    expect(localStorage.length).toBe(0);
  });

  it("conductor sin señal: restaura con su último usuario guardado", async () => {
    conSesion("CONDUCTOR", { nombre: "Juan" });
    const { unmount } = montar();
    expect(await screen.findByText(/^CONDUCTOR\|Juan/)).toBeTruthy();
    unmount();
    simularApi({ "GET /perfil": { sinRed: true } });
    montar();
    expect(await screen.findByText(/^CONDUCTOR\|Juan/)).toBeTruthy();
    expect(localStorage.getItem("usuario")).not.toContain("@"); // no guarda el correo del perfil
  });

  it("sin señal no restaura otros roles aunque haya un usuario guardado", async () => {
    localStorage.setItem("rol", "CLIENTE");
    localStorage.setItem("usuario", JSON.stringify(usuarioGuardado({})));
    simularApi({ "GET /perfil": { sinRed: true } });
    montar();
    expect(await screen.findByText(SIN_RESTAURAR)).toBeTruthy();
  });

  it.each([["alterado", "{no es json"], ["sin id", JSON.stringify(usuarioGuardado({ id: "1" }))]])(
    "sin señal no restaura un usuario guardado %s",
    async (_caso, guardado) => {
      localStorage.setItem("rol", "CONDUCTOR");
      localStorage.setItem("usuario", guardado);
      simularApi({ "GET /perfil": { sinRed: true } });
      montar();
      expect(await screen.findByText(SIN_RESTAURAR)).toBeTruthy();
    },
  );

  it("un rol desconocido del backend no se guarda en localStorage", async () => {
    simularApi({ "GET /perfil": { cuerpo: { ...perfilFalso("CLIENTE"), rol: "<script>" } } });
    render(<SesionProvider><Sonda /></SesionProvider>);
    act(() => screen.getByText("entrar").click());
    await waitFor(() => expect(screen.getByText(/^<script>/)).toBeTruthy());
    expect(localStorage.getItem("rol")).toBeNull();
  });

  it("iniciar con /perfil fallando rechaza, no deja rol y cierra la sesión recién abierta", async () => {
    const mock = simularApi({ "GET /perfil": { status: 500 }, "POST /auth/logout": { status: 204 } });
    const capturado: { iniciar?: () => Promise<void> } = {};
    function Captura() {
      const { iniciar } = useSesion();
      useEffect(() => { capturado.iniciar = iniciar; }, [iniciar]);
      return null;
    }
    render(<SesionProvider><Captura /></SesionProvider>);
    await expect(capturado.iniciar?.()).rejects.toThrow();
    expect(localStorage.getItem("rol")).toBeNull();
    await waitFor(() => expect(rutasPedidas(mock)).toContain("/auth/logout"));
  });

  it("cerrar sin conexión: limpia al instante y completa el cierre al volver la señal", async () => {
    conSesion("CONDUCTOR");
    const { unmount } = montar();
    await screen.findByText(/^CONDUCTOR/);
    const alCerrar = simularApi({ "POST /auth/logout": { sinRed: true } });
    act(() => screen.getByText("salir").click());
    expect(screen.getByText("anonimo")).toBeTruthy();
    expect(Object.keys(localStorage)).toEqual(["cierre-pendiente"]);
    await waitFor(() => expect(alCerrar).toHaveBeenCalledOnce());
    unmount();

    const sinSenal = simularApi({ "POST /auth/logout": { sinRed: true } }); // reabre la app todavía sin señal
    montar();
    await waitFor(() => expect(rutasPedidas(sinSenal)).toEqual(["/auth/logout"]));
    expect(screen.getByText("anonimo")).toBeTruthy();

    const conSenal = simularApi({ "POST /auth/logout": { status: 204 } });
    act(() => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(localStorage.getItem("cierre-pendiente")).toBeNull());
    expect(rutasPedidas(conSenal)).toEqual(["/auth/logout"]); // nunca pidió /perfil
  });

  it("iniciar con empresa y sucursal, renombrar y cerrar", async () => {
    simularApi({
      "GET /perfil": {
        cuerpo: perfilFalso("CLIENTE", {
          organizacion: { tipo: "EMPRESA", id: 2, nombre: "Acme", rnc: "2", contacto: null, correo: null, estado: "ACTIVA" },
          sucursal: { id: 3, nombre: "Norte" },
        }),
      },
    });
    montar();
    localStorage.setItem("rutas-conductor", "{}"); // datos de clientes de la ruta: no deben quedar para el siguiente usuario
    act(() => screen.getByText("entrar").click());
    expect(await screen.findByText("CLIENTE|Usuario de prueba|Acme|Norte|null")).toBeTruthy();
    expect(localStorage.getItem("rol")).toBe("CLIENTE");
    act(() => screen.getByText("renombrar").click());
    expect(screen.getByText("CLIENTE|Nuevo|Acme|Norte|null")).toBeTruthy();
    act(() => screen.getByText("salir").click());
    expect(screen.getByText("anonimo")).toBeTruthy();
    expect(localStorage.getItem("rol")).toBeNull();
    expect(localStorage.getItem("rutas-conductor")).toBeNull();
  });

  it("sesion-expirada cierra la sesión y avisa", async () => {
    conSesion("CONDUCTOR");
    montar();
    await screen.findByText(/^CONDUCTOR/);
    act(() => {
      window.dispatchEvent(new Event("sesion-expirada"));
    });
    await waitFor(() => expect(screen.getByText("anonimo")).toBeTruthy());
    expect(screen.getByText("Tu sesión expiró, vuelve a iniciar sesión")).toBeTruthy();
  });
});
