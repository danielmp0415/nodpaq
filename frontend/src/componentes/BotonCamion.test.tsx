import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BotonCamion } from "./BotonCamion";

const confirmacion = { titulo: "Pedido creado", detalle: "Recogida Mié 16 dic", etiqueta: "PEDIDO", codigo: "PED-0142" };

describe("BotonCamion", () => {
  it("como botón muestra el texto y el monto; sin monto, solo el texto", () => {
    const { rerender } = render(<BotonCamion texto="Crear pedido" monto="RD$ 3,400.00" fase="inicio" rotulo="CARGANDO…" confirmacion={null} />);
    const boton = screen.getByRole("button", { name: /^Crear pedido/ });
    expect(boton.textContent).toContain("RD$ 3,400.00");
    expect(boton.getAttribute("aria-disabled")).toBe("false");
    rerender(<BotonCamion texto="Crear pedido" fase="inicio" rotulo="CARGANDO…" confirmacion={null} />);
    expect(screen.getByRole("button", { name: "Crear pedido" }).textContent).not.toContain("RD$");
  });

  it("en cada fase marca la escena y, con la respuesta, deja la confirmación con el código", () => {
    const { container, rerender } = render(<BotonCamion texto="Crear pedido" fase="cargando" rotulo="CARGANDO…" confirmacion={null} />);
    const escena = container.firstElementChild!;
    expect(escena.getAttribute("data-fase")).toBe("cargando");
    expect(screen.getByRole("button").getAttribute("aria-disabled")).toBe("true");
    rerender(<BotonCamion texto="Crear pedido" fase="sale" rotulo="PED-0142" confirmacion={confirmacion} />);
    expect(escena.getAttribute("data-fase")).toBe("sale");
    expect(screen.getByText("Pedido creado")).toBeTruthy();
    expect(screen.getAllByText("PED-0142")).toHaveLength(2); // en el remolque y en la confirmación
  });
});
