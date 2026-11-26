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
