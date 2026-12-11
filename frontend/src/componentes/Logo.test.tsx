import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LETRAS_FULLROAD, PIEZAS_CAMION } from "../assets/marca/trazos";
import { Logo } from "./Logo";

describe("Logo", () => {
  it("se anuncia como FullRoad y dibuja el camión y las ocho letras", () => {
    render(<Logo />);
    const logo = screen.getByRole("img", { name: "FullRoad" });
    expect(logo.querySelectorAll("path")).toHaveLength(PIEZAS_CAMION.length + LETRAS_FULLROAD.length);
    expect(LETRAS_FULLROAD).toHaveLength(8);
  });

  it("solo anima cuando se pide y respeta la clase extra", () => {
    const { rerender } = render(<Logo className="extra" />);
    const logo = screen.getByRole("img", { name: "FullRoad" });
    expect(logo.getAttribute("class")).toContain("extra");
    expect(logo.getAttribute("class")).not.toMatch(/animado/);
    rerender(<Logo animado />);
    expect(screen.getByRole("img", { name: "FullRoad" }).getAttribute("class")).toMatch(/animado/);
  });

  it("numera las piezas y las letras para escalonar la entrada", () => {
    render(<Logo animado />);
    const trazos = screen.getByRole("img", { name: "FullRoad" }).querySelectorAll("path");
    expect(trazos[1].getAttribute("style")).toContain("--i: 1");
    expect(trazos[PIEZAS_CAMION.length].getAttribute("style")).toContain("--i: 0");
  });
});
