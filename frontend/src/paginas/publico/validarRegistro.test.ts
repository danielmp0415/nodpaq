import { describe, expect, it } from "vitest";
import { OBLIGATORIO, erroresRegistro } from "./validarRegistro";

const completo = {
  razonSocial: "Ozama", rnc: "101010101", contacto: "Carla", correoEmpresa: "e@o.com", provincia: "Santiago", direccion: "Calle 1",
  nombreUsuario: "Carla", email: "c@d.com", password: "secreta123", confirmar: "secreta123",
};
const camion = { placa: "A123456", costo: "35", peso: "5000", volumen: "20" };
const errores = (cambios: Record<string, string>, extra: { esEmpresa?: boolean; camiones?: Record<string, string>[]; acepta?: boolean } = {}) =>
  erroresRegistro({ valores: { ...completo, ...cambios }, esEmpresa: extra.esEmpresa ?? false, camiones: extra.camiones ?? [camion], acepta: extra.acepta ?? true });

describe("erroresRegistro", () => {
  it("un transportista completo no tiene errores; una empresa además exige la sucursal", () => {
    expect(errores({})).toEqual({});
    expect(errores({}, { esEmpresa: true })).toEqual({ sucursal: OBLIGATORIO });
  });

  it("solo espacios cuenta como vacío", () => {
    expect(errores({ razonSocial: "   " })).toEqual({ razonSocial: OBLIGATORIO });
  });

  it("RNC de 9 u 11 dígitos; teléfono opcional pero con formato", () => {
    expect(errores({ rnc: "00112345678" })).toEqual({});
    expect(errores({ rnc: "1234567890" }).rnc).toMatch(/9 dígitos/);
    expect(errores({ telefono: "809-555-0101" })).toEqual({});
    expect(errores({ telefono: "llámame" }).telefono).toMatch(/teléfono válido/);
  });

  it("las contraseñas deben coincidir y tener entre 8 y 72 caracteres", () => {
    expect(errores({ confirmar: "otra-cosa" })).toEqual({ confirmar: "Las contraseñas no coinciden" });
    expect(errores({ password: "x".repeat(73), confirmar: "x".repeat(73) }).password).toMatch(/72/);
  });

  it("cada camión necesita placa y números mayores que 0", () => {
    const rango = "Debe estar entre 0.01 y 99,999,999";
    expect(errores({}, { camiones: [camion, { placa: "", costo: "abc", peso: "-1", volumen: "1e9" }] })).toEqual({
      "camion-1-placa": "Escribe la placa", "camion-1-costo": rango, "camion-1-peso": rango, "camion-1-volumen": rango,
    });
    expect(errores({}, { esEmpresa: true, camiones: [{}] })).toEqual({ sucursal: OBLIGATORIO }); // la empresa no registra camiones
  });

  it("sin aceptar los términos", () => {
    expect(errores({}, { acepta: false }).acepta).toMatch(/aceptar los términos/);
  });
});

describe("formato del correo", () => {
  it("correo con dominio de una o más partes; rechaza sin punto, con '..' y no tarda con entradas largas", () => {
    expect(errores({ email: "a@b.co.uk" })).toEqual({});
    for (const malo of ["a@b", "a@b..com", "a b@c.com", "a@b.com."]) expect(errores({ email: malo }).email).toMatch(/correo válido/);
    const inicio = performance.now();
    errores({ email: `a@${"b".repeat(50_000)}` });
    expect(performance.now() - inicio).toBeLessThan(500);
  });
});
