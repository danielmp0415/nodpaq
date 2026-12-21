import { useState } from "react";

/** Las filas de la página actual y las props de `<Paginacion>`. Si la lista se achica al recargar, baja a la última página. */
export function usePagina<T>(lista: T[], porPagina: number) {
  const [elegida, ir] = useState(1);
  const pagina = Math.min(elegida, Math.max(1, Math.ceil(lista.length / porPagina)));
  return { visibles: lista.slice((pagina - 1) * porPagina, pagina * porPagina), paginacion: { pagina, total: lista.length, porPagina, ir } };
}
