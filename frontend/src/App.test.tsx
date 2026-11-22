// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("muestra el estado del backend", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ status: "ok", database: "connected" }),
      }),
    );
    render(<App />);
    expect(await screen.findByText("Backend: ok · Base de datos: connected")).toBeTruthy();
  });

  it("muestra un error si el backend no responde", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Failed to fetch")));
    render(<App />);
    expect(await screen.findByText("Backend no disponible: Failed to fetch")).toBeTruthy();
  });
});
