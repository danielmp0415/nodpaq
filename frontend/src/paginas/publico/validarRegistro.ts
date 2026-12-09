import { erroresCamion, type TextoCamion } from "../../lib/camion";
import { erroresClave } from "../../lib/password";

// Validación del registro campo por campo antes de llamar a la API: lo que exige el backend
// más el formato de RNC (9 dígitos, u 11 de cédula) y teléfono, que el backend acepta como texto libre.
export type Valores = Record<string, string>;
export type Errores = Record<string, string>;
export type DatosRegistro = { valores: Valores; esEmpresa: boolean; camiones: Valores[]; acepta: boolean };

export const OBLIGATORIO = "Este campo es obligatorio";
const CORREO = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/; // clases sin "." para que no haga backtracking
const MAL_CORREO = "Escribe un correo válido, como nombre@empresa.com";

const OBLIGATORIOS = ["razonSocial", "rnc", "contacto", "correoEmpresa", "provincia", "direccion", "nombreUsuario", "email", "password", "confirmar"];

// Reglas de formato: solo se revisan si el campo tiene algo (vacío lo marca OBLIGATORIOS).
const FORMATOS: [campo: string, valido: (valor: string) => boolean, mensaje: string][] = [
  ["rnc", (s) => /^(\d{9}|\d{11})$/.test(s), "Solo números: 9 dígitos, u 11 si es una cédula"],
  ["correoEmpresa", (s) => CORREO.test(s), MAL_CORREO],
  ["email", (s) => CORREO.test(s), MAL_CORREO],
  ["telefono", (s) => /^[\d\s()+-]{7,15}$/.test(s), "Escribe un teléfono válido, como 809-555-0101"],
];

export const claveCamion = (i: number, campo: string) => `camion-${i}-${campo}`;

function erroresCamiones(camiones: Valores[]): Errores {
  const e: Errores = {};
  camiones.forEach((c, i) => {
    const t: TextoCamion = { placa: c.placa ?? "", peso: c.peso ?? "", volumen: c.volumen ?? "", costo: c.costo ?? "" };
    for (const [campo, mensaje] of Object.entries(erroresCamion(t, true))) e[claveCamion(i, campo)] = mensaje;
  });
  return e;
}

function formatos(v: Valores): Errores {
  const e: Errores = v.password ? erroresClave(v.password, v.confirmar ?? "") : {};
  for (const [campo, valido, mensaje] of FORMATOS) if (v[campo] && !valido(v[campo])) e[campo] = mensaje;
  return e;
}

/** Errores por campo (vacío si todo está bien). */
export function erroresRegistro({ valores: v, esEmpresa, camiones, acepta }: DatosRegistro): Errores {
  const e: Errores = { ...formatos(v), ...(esEmpresa ? {} : erroresCamiones(camiones)) };
  for (const k of esEmpresa ? [...OBLIGATORIOS, "sucursal"] : OBLIGATORIOS) if (!v[k]?.trim()) e[k] = OBLIGATORIO;
  if (!acepta) e.acepta = "Debes aceptar los términos y condiciones para crear la cuenta";
  return e;
}
