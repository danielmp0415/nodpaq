/** Índice de la primera parada sin completar (la que va con "AHORA"); null si ya están todas. */
export function paradaActual(paradas: { completadaEn: string | null }[]): number | null {
  const i = paradas.findIndex((p) => !p.completadaEn);
  return i < 0 ? null : i;
}
