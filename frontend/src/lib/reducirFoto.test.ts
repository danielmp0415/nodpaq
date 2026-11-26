import { afterEach, describe, expect, it, vi } from "vitest";
import { reducirFoto } from "./reducirFoto";

afterEach(() => vi.unstubAllGlobals());

describe("reducirFoto", () => {
  it("deja el lado mayor en 1600 px y devuelve JPEG", async () => {
    const dibujar = vi.fn();
    const lienzo = { width: 0, height: 0, getContext: () => ({ drawImage: dibujar }), toDataURL: vi.fn(() => "data:image/jpeg;base64,AAA") };
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.resolve({ width: 4000, height: 3000, close: vi.fn() })));
    vi.spyOn(document, "createElement").mockReturnValue(lienzo as unknown as HTMLCanvasElement);

    const url = await reducirFoto(new File(["x"], "foto.jpg", { type: "image/jpeg" }));

    expect([lienzo.width, lienzo.height]).toEqual([1600, 1200]);
    expect(lienzo.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.8);
    expect(url).toBe("data:image/jpeg;base64,AAA");
  });

  it("no agranda una foto que ya cabe", async () => {
    const lienzo = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }), toDataURL: () => "data:image/jpeg;base64,BBB" };
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.resolve({ width: 800, height: 600, close: vi.fn() })));
    vi.spyOn(document, "createElement").mockReturnValue(lienzo as unknown as HTMLCanvasElement);
    await reducirFoto(new File(["x"], "f.png", { type: "image/png" }));
    expect([lienzo.width, lienzo.height]).toEqual([800, 600]);
  });
});
