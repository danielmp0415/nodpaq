import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App", () => {
  it("monta con sesión y rutas", () => {
    render(<App />);
    expect(screen.getByText("Plataforma Digital de Optimización Logística")).toBeTruthy();
  });
});
