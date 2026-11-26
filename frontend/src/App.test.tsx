import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App", () => {
  it("monta con sesión y rutas: sin sesión cae en /login", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});
