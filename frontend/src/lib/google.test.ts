import { describe, expect, it, vi } from "vitest";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

vi.mock("@googlemaps/js-api-loader", () => ({ setOptions: vi.fn(), importLibrary: vi.fn(() => Promise.resolve({})) }));

describe("cargarGoogle", () => {
  it("sin clave devuelve null y no carga nada", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    const { cargarGoogle } = await import("./google");
    expect(await cargarGoogle()).toBeNull();
    expect(importLibrary).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("con clave carga places, maps, marker y routes una sola vez", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "clave");
    const g = { maps: {} };
    vi.stubGlobal("google", g);
    const { cargarGoogle } = await import("./google");
    expect(await cargarGoogle()).toBe(g);
    await cargarGoogle();
    expect(setOptions).toHaveBeenCalledWith({ key: "clave", v: "weekly" });
    expect(vi.mocked(importLibrary).mock.calls.map((c) => c[0])).toEqual(["places", "maps", "marker", "routes"]);
    vi.unstubAllEnvs();
  });
});
