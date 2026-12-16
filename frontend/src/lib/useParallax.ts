import { useEffect, type RefObject } from "react";

/** Avance de `el` por la pantalla: -1 cuando asoma por abajo, 0 centrado, 1 cuando se va por arriba. */
export function avance(el: Element, alto = window.innerHeight): number {
  const r = el.getBoundingClientRect();
  const p = (alto / 2 - (r.top + r.height / 2)) / (alto / 2 + r.height / 2);
  return Math.max(-1, Math.min(1, p));
}

const movimientoReducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** La foto (más alta que su marco) se desplaza `intensidad` % de su alto en sentido contrario al scroll: avanza más lento
 * que la página. Solo trabaja con el marco en pantalla; en el teléfono va a la mitad y con «reducir movimiento» no se mueve. */
export function useParallax(marco: RefObject<Element | null>, foto: RefObject<HTMLElement | null>, intensidad: number) {
  useEffect(() => {
    const m = marco.current, f = foto.current;
    if (!m || !f || typeof IntersectionObserver === "undefined" || movimientoReducido()) return;
    let visible = false, pendiente = false, cuadro = 0;
    const pintar = () => {
      pendiente = false;
      const i = window.innerWidth < 768 ? intensidad / 2 : intensidad;
      f.style.transform = `translate3d(0, ${(avance(m) * i).toFixed(2)}%, 0)`;
    };
    const pedir = () => {
      if (!visible || pendiente) return;
      pendiente = true;
      cuadro = requestAnimationFrame(pintar);
    };
    const observador = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; pedir(); });
    observador.observe(m);
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      observador.disconnect();
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      cancelAnimationFrame(cuadro);
    };
  }, [marco, foto, intensidad]);
}
