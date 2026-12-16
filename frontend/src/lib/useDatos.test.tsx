import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useDatos } from "./useDatos";

describe("useDatos", () => {
  it("carga datos y recarga", async () => {
    const cargar = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
    const { result } = renderHook(() => useDatos<string>(cargar, []));
    expect(result.current.cargando).toBe(true);
    await waitFor(() => expect(result.current.datos).toBe("a"));
    act(() => result.current.recargar());
    await waitFor(() => expect(result.current.datos).toBe("b"));
    expect(result.current.cargando).toBe(false);
  });

  it("recargar conserva los datos viejos con cargando hasta que llega el nuevo", async () => {
    let resolver: (v: string) => void = () => undefined;
    const cargar = vi.fn().mockResolvedValueOnce("viejo").mockReturnValueOnce(new Promise<string>((r) => { resolver = r; }));
    const { result } = renderHook(() => useDatos<string>(cargar, []));
    await waitFor(() => expect(result.current.datos).toBe("viejo"));
    act(() => result.current.recargar());
    expect(result.current.datos).toBe("viejo");
    expect(result.current.cargando).toBe(true);
    await act(() => { resolver("nuevo"); return Promise.resolve(); });
    expect(result.current.datos).toBe("nuevo");
    expect(result.current.cargando).toBe(false);
  });

  it("al cambiar deps oculta lo viejo y marca cargando", async () => {
    const cargar = vi.fn((n: number) => Promise.resolve(`dato${n}`));
    const { result, rerender } = renderHook(({ n }) => useDatos<string>(() => cargar(n), [n]), { initialProps: { n: 1 } });
    await waitFor(() => expect(result.current.datos).toBe("dato1"));
    rerender({ n: 2 });
    expect(result.current.cargando).toBe(true);
    expect(result.current.datos).toBeNull();
    await waitFor(() => expect(result.current.datos).toBe("dato2"));
    expect(result.current.cargando).toBe(false);
  });

  it("ultimos conserva lo último que cargó bien al cambiar deps y ante un error", async () => {
    const cargar = vi.fn((n: number) => (n === 3 ? Promise.reject(new Error("falla")) : Promise.resolve(`dato${n}`)));
    const { result, rerender } = renderHook(({ n }) => useDatos<string>(() => cargar(n), [n]), { initialProps: { n: 1 } });
    expect(result.current.ultimos).toBeNull();
    await waitFor(() => expect(result.current.ultimos).toBe("dato1"));
    rerender({ n: 2 });
    expect(result.current.datos).toBeNull();
    expect(result.current.ultimos).toBe("dato1");
    await waitFor(() => expect(result.current.ultimos).toBe("dato2"));
    rerender({ n: 3 });
    await waitFor(() => expect(result.current.error).toBe("falla"));
    expect(result.current.ultimos).toBe("dato2");
  });

  it("expone el error", async () => {
    const { result } = renderHook(() => useDatos<string>(() => Promise.reject(new Error("falló")), []));
    await waitFor(() => expect(result.current.error).toBe("falló"));
    expect(result.current.datos).toBeNull();
  });

  it("error que no es Error → mensaje genérico", async () => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- probar un rechazo que no es Error
    const { result } = renderHook(() => useDatos<string>(() => Promise.reject("x"), []));
    await waitFor(() => expect(result.current.error).toBe("Error inesperado"));
  });
});
