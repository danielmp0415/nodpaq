import { describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { mesActual } from "./formato";
import { useMes } from "./useMes";

function montar(url: string) {
  const salida: { mes?: ReturnType<typeof useMes>; busqueda?: string } = {};
  function Prueba() {
    salida.mes = useMes();
    salida.busqueda = useLocation().search;
    return null;
  }
  render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Prueba /> }], { initialEntries: [url] })} />);
  return salida;
}

describe("useMes", () => {
  it("lee ?mes de la URL", () => {
    const s = montar("/?mes=2026-10&vista=x");
    expect(s.mes?.mes).toBe("2026-10");
    expect(s.mes?.esActual).toBe(false);
  });

  it.each(["hola", "2026-13", "2026-00", "9999-01"])("?mes=%s inválido o futuro → mes actual", (m) => {
    const s = montar(`/?mes=${m}`);
    expect(s.mes?.mes).toBe(mesActual());
    expect(s.mes?.esActual).toBe(true);
  });

  it("elegir conserva los otros parámetros y volver quita mes", () => {
    const s = montar("/?vista=x");
    act(() => s.mes?.elegir("2026-09"));
    expect(new URLSearchParams(s.busqueda).get("vista")).toBe("x");
    expect(s.mes?.mes).toBe("2026-09");
    act(() => s.mes?.volver());
    expect(s.busqueda).toBe("?vista=x");
    expect(s.mes?.esActual).toBe(true);
  });
});
