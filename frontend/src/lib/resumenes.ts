import type { RutaDTO } from "../api/rutas";

/** Fracción ocupada del camión: la mayor entre peso y volumen de lo que recoge (como `ocupacionMedia` del backend). */
export function ocupacion(r: RutaDTO): number {
  const recogidas = r.paradas.filter((p) => p.tipo === "RECOGIDA");
  const fraccion = (usado: number, capacidad: number) => (capacidad > 0 ? usado / capacidad : 0);
  return Math.max(
    fraccion(recogidas.reduce((s, p) => s + p.pesoKg, 0), r.capacidadPesoKg),
    fraccion(recogidas.reduce((s, p) => s + p.volumenM3, 0), r.capacidadVolumenM3),
  );
}
