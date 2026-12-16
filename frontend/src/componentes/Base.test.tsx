import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { Boton } from "./Boton";
import { Campo } from "./Campo";
import { Encabezado } from "./Encabezado";
import { Insignia } from "./Insignia";
import { Modal } from "./Modal";
import { Pestanas } from "./Pestanas";
import { Precio, TEXTO_ESTIMADO, TEXTO_FINAL } from "./Precio";
import { Tarjeta } from "./Tarjeta";
import { ToastProvider, useToast } from "./Toast";

function ModalDePrueba({ alCerrar }: { alCerrar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button onClick={() => setAbierto(true)}>abrir</button>
      <Modal titulo="Confirmar" abierto={abierto} alCerrar={() => { setAbierto(false); alCerrar(); }}>
        <button>uno</button>
        <button>dos</button>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("se cierra con Esc y devuelve el foco", async () => {
    const alCerrar = vi.fn();
    render(<ModalDePrueba alCerrar={alCerrar} />);
    await userEvent.click(screen.getByText("abrir"));
    expect(screen.getByRole("dialog", { name: "Confirmar" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByText("abrir"));
  });

  it("Esc cierra aunque el foco esté fuera de la caja", async () => {
    const alCerrar = vi.fn();
    render(<ModalDePrueba alCerrar={alCerrar} />);
    await userEvent.click(screen.getByText("abrir"));
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard("{Escape}");
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it("con dos modales abiertos, Esc cierra solo el de arriba", async () => {
    const abajo = vi.fn();
    const arriba = vi.fn();
    render(<><Modal titulo="Abajo" abierto alCerrar={abajo}><p>a</p></Modal><Modal titulo="Arriba" abierto alCerrar={arriba}><p>b</p></Modal></>);
    await userEvent.keyboard("{Escape}");
    expect(arriba).toHaveBeenCalledTimes(1);
    expect(abajo).not.toHaveBeenCalled();
  });

  it("se cierra con clic en el fondo, no dentro de la caja", async () => {
    const alCerrar = vi.fn();
    render(<ModalDePrueba alCerrar={alCerrar} />);
    await userEvent.click(screen.getByText("abrir"));
    await userEvent.click(screen.getByText("uno"));
    expect(alCerrar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it("atrapa el foco con Tab y Shift+Tab", async () => {
    render(<ModalDePrueba alCerrar={() => undefined} />);
    await userEvent.click(screen.getByText("abrir"));
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByText("uno"));
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByText("uno"));
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByText("dos"));
  });
});

function Disparador() {
  const toast = useToast();
  return <button onClick={() => toast("Guardado")}>avisar</button>;
}

describe("Toast", () => {
  it("aparece y se va a los 4 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ToastProvider><Disparador /></ToastProvider>);
    await userEvent.click(screen.getByText("avisar"));
    expect(screen.getByRole("status").textContent).toBe("Guardado");
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("la región de estado siempre está montada y repetir el mensaje reinicia los 4 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ToastProvider><Disparador /></ToastProvider>);
    expect(screen.getByRole("status").textContent).toBe("");
    await userEvent.click(screen.getByText("avisar"));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await userEvent.click(screen.getByText("avisar"));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole("status").textContent).toBe("Guardado");
    await act(() => vi.advanceTimersByTimeAsync(1100));
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("antes de irse baja (clase de salida) y los errores llevan su propio tono", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const Fallar = () => { const t = useToast(); return <button onClick={() => t("No se pudo", "error")}>fallar</button>; };
    render(<ToastProvider><Disparador /><Fallar /></ToastProvider>);
    await userEvent.click(screen.getByText("fallar"));
    const aviso = () => screen.getByRole("status").firstElementChild!;
    expect(aviso().className).toMatch(/error/);
    expect(aviso().className).not.toMatch(/saliendo/);
    await act(() => vi.advanceTimersByTimeAsync(3800));
    expect(aviso().className).toMatch(/saliendo/);
    await userEvent.click(screen.getByText("avisar"));
    expect(aviso().className).toMatch(/exito/);
  });

  it("useToast fuera del proveedor falla", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Disparador />)).toThrow("useToast requiere ToastProvider");
  });
});

describe("Boton, Campo, Insignia, Tarjeta, Pestanas", () => {
  it("Boton con cargando se desactiva y muestra 'Enviando…'", () => {
    render(<Boton cargando>Guardar</Boton>);
    const b = screen.getByRole("button");
    expect(b.textContent).toBe("Enviando…");
    expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it("Boton sin clase extra no deja espacio final en className", () => {
    render(<Boton>Ok</Boton>);
    expect(screen.getByRole("button").className).not.toMatch(/\s$/);
  });

  it("Campo asocia etiqueta y muestra el error", () => {
    render(<Campo etiqueta="Correo" error="Obligatorio" />);
    const input = screen.getByLabelText("Correo");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Obligatorio");
  });

  it("Campo sin error no marca inválido", () => {
    render(<Campo etiqueta="Correo" />);
    expect(screen.getByLabelText("Correo").getAttribute("aria-invalid")).toBeNull();
  });

  it("Insignia y Tarjeta muestran su contenido; Pestanas marca la activa", () => {
    render(
      <MemoryRouter initialEntries={["/b"]}>
        <Insignia tono="exito" texto="HECHA" />
        <Tarjeta>contenido</Tarjeta>
        <Pestanas items={[{ texto: "A", a: "/a" }, { texto: "B", a: "/b" }]} />
      </MemoryRouter>,
    );
    expect(screen.getByText("HECHA")).toBeTruthy();
    expect(screen.getByText("contenido")).toBeTruthy();
    expect(screen.getByText("B").getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("A").getAttribute("aria-current")).toBeNull();
  });
});

describe("Precio y Encabezado", () => {
  it("con la ruta abierta el precio es ESTIMADO y lo explica", () => {
    render(<Precio precio={1612.8} estado="ASIGNADO" />);
    expect(screen.getByText("RD$ 1,612.80")).toBeTruthy();
    expect(screen.getByText("ESTIMADO")).toBeTruthy();
    expect(screen.getByRole("img", { name: TEXTO_ESTIMADO })).toBeTruthy();
  });

  it("con la ruta cerrada el precio es FINAL", () => {
    render(<Precio precio={1612.8} estado="PROGRAMADO" />);
    expect(screen.getByText("FINAL")).toBeTruthy();
    expect(screen.getByRole("img", { name: TEXTO_FINAL })).toBeTruthy();
  });

  it("Encabezado muestra título, texto y '+ Nuevo pedido'", () => {
    render(<MemoryRouter><Encabezado titulo="Panel" texto="Resumen" /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Panel" })).toBeTruthy();
    expect(screen.getByText("Resumen")).toBeTruthy();
    expect(screen.getByRole("link", { name: "+ Nuevo pedido" }).getAttribute("href")).toBe("/empresa/pedidos/nuevo");
  });
});
