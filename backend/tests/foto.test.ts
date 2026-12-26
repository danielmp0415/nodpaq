import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { manejadorErrores } from "../src/http/errores.js";
import { recibirImagen } from "../src/http/foto.js";
import { auth, crearEmpresa } from "./helpers.js";

const PARTE = 'Content-Disposition: form-data; name="foto"; filename="a.png"';
const CASOS: [string, string, string][] = [
  ["cortado a la mitad", "multipart/form-data; boundary=x", `--x\r\n${PARTE}\r\n\r\nabc`],
  ["con un encabezado inválido", "multipart/form-data; boundary=x", "--x\r\nmalo\r\n\r\nabc\r\n--x--\r\n"],
  ["sin separador", "multipart/form-data", "abc"],
];

const app = express();
app.post("/foto", recibirImagen("foto", 0), (req, res) => void res.json({ bytes: req.file?.size ?? null }));
app.use(manejadorErrores);

describe("recibirImagen: un archivo mal formado es error del cliente, no del servidor (hallazgo de OWASP ZAP)", () => {
  const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
  beforeEach(() => void consola.mockClear());

  it.each(CASOS)("formulario %s → 400, sin registrarlo como fallo", async (_caso, tipo, cuerpo) => {
    const res = await request(app).post("/foto").set("Content-Type", tipo).send(cuerpo);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Solicitud inválida" });
    expect(consola).not.toHaveBeenCalled();
  });

  it("un formulario válido llega completo y el tope de tamaño conserva su mensaje", async () => {
    expect((await request(app).post("/foto").attach("foto", Buffer.from("abc"), "a.png")).body).toEqual({ bytes: 3 });
    const grande = await request(app).post("/foto").attach("foto", Buffer.alloc(10 * 1024 * 1024 + 1), "a.png");
    expect(grande.status).toBe(400);
    expect(grande.body).toEqual({ error: "La foto debe ser JPG o PNG de hasta 10 MB" });
  });

  it("PUT /perfil/logo, donde lo encontró ZAP, responde 400", async () => {
    const api = createApp();
    const { token } = await crearEmpresa(api);
    const [, tipo, cuerpo] = CASOS[0];
    const res = await request(api).put("/perfil/logo").set(auth(token)).set("Content-Type", tipo).send(cuerpo.replace('"foto"', '"logo"'));
    expect({ status: res.status, body: res.body as unknown }).toEqual({ status: 400, body: { error: "Solicitud inválida" } });
  });
});
