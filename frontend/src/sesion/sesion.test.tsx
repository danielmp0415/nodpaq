import { useEffect } from "react";
import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { panelDeRol, SesionProvider, useSesion } from "./sesion";
import { conSesion, jwtFalso, perfilFalso, simularApi } from "../test/fetch";

function Sonda() {
  const { usuario, aviso, iniciar, cerrar, renombrar } = useSesion();
  return (
    <div>
      <p>{usuario ? `${usuario.rol}|${usuario.nombre}|${usuario.organizacion}|${usuario.sucursal}|${usuario.estadoTransportista}` : "anonimo"}</p>
      <p>{aviso ?? "sin aviso"}</p>
      <button onClick={() => void iniciar(jwtFalso("CLIENTE"))}>entrar</button>
      <button onClick={cerrar}>salir</button>
      <button onClick={() => renombrar("Nuevo")}>renombrar</button>
    </div>
  );
}
const usuarioGuardado = (o: object) => ({ id: 1, rol: "CONDUCTOR", nombre: "Juan", organizacion: null, sucursal: null, estadoTransportista: null, ...o });
const montar = () => render(<SesionProvider><Sonda /></SesionProvider>);

describe("sesión", () => {
  it("panelDeRol", () => {
    expect(panelDeRol("ADMIN_CLIENTE")).toBe("/empresa");
    expect(panelDeRol("CLIENTE")).toBe("/empresa");
    expect(panelDeRol("ADMIN_TRANSPORTISTA")).toBe("/transportista");
    expect(panelDeRol("CONDUCTOR")).toBe("/conductor");
    expect(panelDeRol("ADMIN_PLATAFORMA")).toBe("/plataforma");
  });

  it("restaura la sesión desde el token guardado", async () => {
    conSesion("ADMIN_TRANSPORTISTA", {
      organizacion: { tipo: "TRANSPORTISTA", id: 1, nombre: "TransRD", rnc: "1", contacto: null, correo: null, estado: "PENDIENTE" },
    });
    montar();
    expect(await screen.findByText("ADMIN_TRANSPORTISTA|Usuario de prueba|TransRD|null|PENDIENTE")).toBeTruthy();
  });

  it("restaurar con /perfil 500: quita el token, termina de cargar y avisa", async () => {
    localStorage.setItem("token", jwtFalso("CLIENTE"));
    simularApi({ "GET /perfil": { status: 500 } });
    montar();
    expect(await screen.findByText("No se pudo restaurar la sesión, vuelve a iniciar sesión")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("conductor sin señal: restaura con el último perfil guardado y conserva el token", async () => {
    localStorage.setItem("token", jwtFalso("CONDUCTOR"));
    simularApi({ "GET /perfil": { cuerpo: perfilFalso("CONDUCTOR", { nombre: "Juan" }) } });
    const { unmount } = montar();
    expect(await screen.findByText(/^CONDUCTOR\|Juan/)).toBeTruthy();
    unmount();
    simularApi({ "GET /perfil": { sinRed: true } });
    montar();
    expect(await screen.findByText(/^CONDUCTOR\|Juan/)).toBeTruthy();
    expect(localStorage.getItem("token")).not.toBeNull();
    expect(localStorage.getItem("usuario")).not.toContain("@"); // no guarda el correo del perfil
  });

  it("sin señal no restaura otros roles ni sin perfil guardado, y cerrar sesión borra la copia", async () => {
    localStorage.setItem("token", jwtFalso("CONDUCTOR"));
    simularApi({ "GET /perfil": { sinRed: true } });
    const { unmount } = montar();
    expect(await screen.findByText("No se pudo restaurar la sesión, vuelve a iniciar sesión")).toBeTruthy();
    unmount();
    localStorage.setItem("token", jwtFalso("CLIENTE"));
    localStorage.setItem("usuario", JSON.stringify(usuarioGuardado({ rol: "CLIENTE" })));
    montar();
    expect(await screen.findByText("No se pudo restaurar la sesión, vuelve a iniciar sesión")).toBeTruthy();
    expect(localStorage.getItem("usuario")).toBeNull();
  });

  it("sin señal no usa un perfil guardado de otro usuario", async () => {
    const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=/g, "");
    localStorage.setItem("token", `${b64({ alg: "none" })}.${b64({ rol: "CONDUCTOR", id: 7 })}.`);
    localStorage.setItem("usuario", JSON.stringify(usuarioGuardado({ id: 8, nombre: "Otro" })));
    simularApi({ "GET /perfil": { sinRed: true } });
    montar();
    expect(await screen.findByText("No se pudo restaurar la sesión, vuelve a iniciar sesión")).toBeTruthy();
  });

  it("restaurar con token malformado: quita el token y avisa", async () => {
    localStorage.setItem("token", "basura");
    simularApi({ "GET /perfil": { cuerpo: perfilFalso("CLIENTE") } });
    montar();
    expect(await screen.findByText("No se pudo restaurar la sesión, vuelve a iniciar sesión")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("iniciar con /perfil fallando rechaza y quita el token", async () => {
    simularApi({ "GET /perfil": { status: 500 } });
    const capturado: { iniciar?: (t: string) => Promise<void> } = {};
    function Captura() {
      const { iniciar } = useSesion();
      useEffect(() => { capturado.iniciar = iniciar; }, [iniciar]);
      return null;
    }
    render(<SesionProvider><Captura /></SesionProvider>);
    await expect(capturado.iniciar?.(jwtFalso("CLIENTE"))).rejects.toThrow();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("iniciar con empresa y sucursal, renombrar y cerrar sin tocar dispositivo", async () => {
    simularApi({
      "GET /perfil": {
        cuerpo: perfilFalso("CLIENTE", {
          organizacion: { tipo: "EMPRESA", id: 2, nombre: "Acme", rnc: "2", contacto: null, correo: null, estado: "ACTIVA" },
          sucursal: { id: 3, nombre: "Norte" },
        }),
      },
    });
    localStorage.setItem("dispositivo", "d1");
    localStorage.setItem("rutas-conductor", "{}"); // datos de clientes de la ruta: no deben quedar para el siguiente usuario
    montar();
    act(() => screen.getByText("entrar").click());
    expect(await screen.findByText("CLIENTE|Usuario de prueba|Acme|Norte|null")).toBeTruthy();
    expect(localStorage.getItem("token")).toBe(jwtFalso("CLIENTE"));
    act(() => screen.getByText("renombrar").click());
    expect(screen.getByText("CLIENTE|Nuevo|Acme|Norte|null")).toBeTruthy();
    act(() => screen.getByText("salir").click());
    expect(screen.getByText("anonimo")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("dispositivo")).toBe("d1");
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

  it("si el perfil falla, queda sin sesión", async () => {
    localStorage.setItem("token", jwtFalso("CLIENTE"));
    simularApi({ "GET /perfil": { status: 500 } });
    montar();
    await waitFor(() => expect(screen.getByText("anonimo")).toBeTruthy());
  });
});
