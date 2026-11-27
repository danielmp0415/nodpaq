import { afterEach, describe, expect, it, vi } from "vitest";
import { reducirFoto } from "./reducirFoto";

afterEach(() => vi.unstubAllGlobals());

describe("reducirFoto", () => {
  it("deja el lado mayor en 1600 px y devuelve JPEG", async () => {
    const dibujar = vi.fn();
    const fillRect = vi.fn();
    const lienzo = { width: 0, height: 0, getContext: () => ({ drawImage: dibujar, fillRect, fillStyle: "" }), toDataURL: vi.fn(() => "data:image/jpeg;base64,AAA") };
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.resolve({ width: 4000, height: 3000, close: vi.fn() })));
    vi.spyOn(document, "createElement").mockReturnValue(lienzo as unknown as HTMLCanvasElement);

    const url = await reducirFoto(new File(["x"], "foto.jpg", { type: "image/jpeg" }));

    expect([lienzo.width, lienzo.height]).toEqual([1600, 1200]);
    expect(lienzo.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.8);
    expect(url).toBe("data:image/jpeg;base64,AAA");
    expect(fillRect).toHaveBeenCalledWith(0, 0, 1600, 1200); // fondo blanco antes de dibujar
  });

  it("no agranda una foto que ya cabe", async () => {
    const lienzo = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" }), toDataURL: () => "data:image/jpeg;base64,BBB" };
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.resolve({ width: 800, height: 600, close: vi.fn() })));
    vi.spyOn(document, "createElement").mockReturnValue(lienzo as unknown as HTMLCanvasElement);
    await reducirFoto(new File(["x"], "f.png", { type: "image/png" }));
    expect([lienzo.width, lienzo.height]).toEqual([800, 600]);
  });

  it("falla con un mensaje claro si no hay contexto 2D", async () => {
    const lienzo = { width: 0, height: 0, getContext: () => null };
    const cerrar = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.resolve({ width: 10, height: 10, close: cerrar })));
    vi.spyOn(document, "createElement").mockReturnValue(lienzo as unknown as HTMLCanvasElement);
    await expect(reducirFoto(new File(["x"], "f.png", { type: "image/png" }))).rejects.toThrow("No se pudo preparar la foto");
    expect(cerrar).toHaveBeenCalledOnce();
  });
});
