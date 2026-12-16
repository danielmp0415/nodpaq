import { useEffect, useState, type RefObject } from "react";

const movimientoReducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** true desde que el elemento entra en pantalla (una sola vez). Sin IntersectionObserver o con «reducir
 * movimiento» es true de entrada: el contenido se ve en su estado final, sin animar. */
export function useAlVer(ref: RefObject<Element | null>, umbral = 0.35): boolean {
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === "undefined" || movimientoReducido());
  useEffect(() => {
    const el = ref.current;
    if (visto || !el) return;
    const observador = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      setVisto(true);
      observador.disconnect();
    }, { threshold: umbral });
    observador.observe(el);
    return () => observador.disconnect();
  }, [ref, umbral, visto]);
  return visto;
}

const vistas = new Set<string>();

/** true solo la primera vez que se monta `clave` en esta visita: al volver a una pantalla no se repite la animación. */
export function usePrimeraVez(clave: string): boolean {
  const [primera] = useState(() => !vistas.has(clave));
  useEffect(() => { vistas.add(clave); }, [clave]);
  return primera;
}

/** Solo para pruebas: olvida qué pantallas ya se vieron. */
export const olvidarVistas = () => vistas.clear();
