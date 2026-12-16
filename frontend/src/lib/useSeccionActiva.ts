import { useEffect, useState } from "react";

/** id de la sección que ocupa la franja central de la pantalla (null arriba del todo o sin IntersectionObserver). */
export function useSeccionActiva(ids: readonly string[]): string | null {
  const [activa, setActiva] = useState<string | null>(null);
  const clave = ids.join(" ");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const visibles = new Set<string>();
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? visibles.add(e.target.id) : visibles.delete(e.target.id)));
      setActiva(clave.split(" ").find((id) => visibles.has(id)) ?? null);
    }, { rootMargin: "-45% 0px -50% 0px" });
    clave.split(" ").forEach((id) => { const el = document.getElementById(id); if (el) observador.observe(el); });
    return () => observador.disconnect();
  }, [clave]);
  return activa;
}
