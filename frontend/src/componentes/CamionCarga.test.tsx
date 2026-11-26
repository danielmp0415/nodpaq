import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ocupacionFalsa } from "../test/pedido";
import { CamionCarga } from "./CamionCarga";

describe("CamionCarga", () => {
  it("CamionCarga calcula LIBRE = capacidad − cargas", () => {
    render(<CamionCarga ocupacion={ocupacionFalsa} />);
    expect(screen.getByText("LIBRE 900 kg")).toBeTruthy();
    expect(screen.getByText("LIBRE 5 m³")).toBeTruthy();
    expect(screen.getByText("TÚ 800 kg")).toBeTruthy();
    expect(screen.getByText("B 1,100 kg")).toBeTruthy();
  });

  it("sin espacio libre no dibuja LIBRE", () => {
    render(<CamionCarga ocupacion={{ ...ocupacionFalsa, capacidadPesoKg: 4100, capacidadVolumenM3: 15 }} />);
    expect(screen.queryByText(/LIBRE/)).toBeNull();
  });
});
