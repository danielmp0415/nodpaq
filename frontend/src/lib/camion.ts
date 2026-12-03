// Validación de un camión (Flota y registro de transportista): mismos límites que la columna numeric del backend.
export type TextoCamion = { placa: string; peso: string; volumen: string; costo: string };
export type ErroresCamion = Partial<Record<keyof TextoCamion, string>>;

const enRango = (v: string) => Number(v) >= 0.01 && Number(v) < 100000000;
const MENSAJE = "Debe estar entre 0.01 y 99,999,999";

export function erroresCamion(t: TextoCamion, nuevo: boolean): ErroresCamion {
  return {
    ...(nuevo && !t.placa.trim() && { placa: "Escribe la placa" }),
    ...(!enRango(t.peso) && { peso: MENSAJE }),
    ...(!enRango(t.volumen) && { volumen: MENSAJE }),
    ...(!enRango(t.costo) && { costo: MENSAJE }),
  };
}
