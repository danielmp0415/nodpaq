import { describe, expect, it, vi } from "vitest";

const sendMail = vi.fn().mockResolvedValue(undefined);
const createTransport = vi.fn(() => ({ sendMail }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

describe("enviarCorreo", () => {
  it("crea el transporte una sola vez y envía con el remitente configurado", async () => {
    const { enviarCorreo } = await import("../src/lib/correo.js");
    await enviarCorreo({ para: "a@x.do", asunto: "Hola", texto: "cuerpo" });
    await enviarCorreo({ para: "b@x.do", asunto: "Hola", texto: "cuerpo" });
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "a@x.do", subject: "Hola", text: "cuerpo", from: expect.any(String) as string }));
    expect(sendMail).toHaveBeenCalledTimes(2);
    await enviarCorreo({ para: "c@x.do", asunto: "Foto", texto: "t", adjuntos: [{ nombre: "f.jpg", ruta: "/tmp/f.jpg" }] });
    expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ attachments: [{ filename: "f.jpg", path: "/tmp/f.jpg" }] }));
  });
});
