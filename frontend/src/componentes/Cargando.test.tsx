import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cargando } from "./Cargando";

describe("Cargando", () => {
  it("anuncia «Cargando…» y dibuja la forma de una página", () => {
    const { container } = render(<Cargando />);
    expect(screen.getByRole("status").textContent).toBe("Cargando…");
    expect(container.querySelectorAll("[class*=fila]")).toHaveLength(5);
    expect(container.querySelector("[class*=titulo]")).not.toBeNull();
  });

  it("el panel suma tres métricas; la tabla va sin encabezado", () => {
    const panel = render(<Cargando forma="panel" />);
    expect(panel.container.querySelectorAll("[class*=cifra]")).toHaveLength(3);
    panel.unmount();
    const { container } = render(<Cargando forma="tabla" filas={2} />);
    expect(container.querySelector("[class*=titulo]")).toBeNull();
    expect(container.querySelectorAll("[class*=fila]")).toHaveLength(2);
  });
});
