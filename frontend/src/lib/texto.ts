import type { PedidoDTO } from "../api/tipos";

/** "Villa Mella, Santo Domingo Norte" → "Villa Mella". */
export const nombreCorto = (direccion: string) => (direccion.split(",")[0] ?? "").trim();

/** "Herrera – Villa Mella" */
export const trayecto = (p: PedidoDTO) => `${nombreCorto(p.origen.direccion)} – ${nombreCorto(p.destino.direccion)}`;

const plano = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Búsqueda de las listas: sin distinguir mayúsculas ni tildes; vacía coincide con todo. */
export const contiene = (campos: (string | null)[], busqueda: string) =>
  campos.some((c) => c !== null && plano(c).includes(plano(busqueda.trim())));

/** "1 ruta", "3 rutas". */
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
