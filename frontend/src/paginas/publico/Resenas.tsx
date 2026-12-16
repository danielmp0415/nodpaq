import { useCallback, useEffect, useRef, useState } from "react";
import { RESENAS, type Resena } from "../../datos/resenas-demo";
import estilos from "./Resenas.module.css";

const INTERVALO_MS = 6000;
const iniciales = (nombre: string) => nombre.split(" ").map((p) => p[0]).slice(0, 2).join("");

function Tarjeta({ r }: { r: Resena }) {
  return (
    <li className={estilos.tarjeta}>
      <figure>
        <p className={estilos.estrellas} role="img" aria-label={`${r.nota} de 5, de ejemplo`}>{"★".repeat(r.nota)}<span>{"★".repeat(5 - r.nota)}</span></p>
        <blockquote>{r.cita}</blockquote>
        <figcaption>
          <span className={`${estilos.inicial} ${r.tipo === "Cliente" ? estilos.cliente : estilos.transportista}`} aria-hidden="true">{iniciales(r.nombre)}</span>
          <span><b>{r.nombre}</b><span>{r.cargo} · {r.empresa}</span></span>
          <span className={estilos.tipo}>{r.tipo}</span>
        </figcaption>
      </figure>
    </li>
  );
}

// Carrusel sobre un desplazamiento horizontal nativo (scroll-snap): funciona con el dedo, la rueda y el teclado.
// Avanza solo cada 6 s salvo con «reducir movimiento», y se detiene mientras el puntero o el foco están dentro.
function contarVisibles(el: HTMLUListElement | null) {
  const primera = el?.firstElementChild as HTMLElement | null | undefined;
  return el && primera && primera.offsetWidth > 0 ? Math.max(1, Math.round(el.clientWidth / primera.offsetWidth)) : 1;
}

// Cuántas tarjetas caben (3 en escritorio, 2 en tableta, 1 en móvil): define cuántas posiciones tiene el carrusel.
function useVisibles(pista: React.RefObject<HTMLUListElement | null>) {
  const [visibles, setVisibles] = useState(1);
  useEffect(() => {
    const medir = () => setVisibles(contarVisibles(pista.current));
    medir();
    addEventListener("resize", medir);
    return () => removeEventListener("resize", medir);
  }, [pista]);
  return visibles;
}

function useCarrusel(total: number) {
  const pista = useRef<HTMLUListElement>(null);
  const pausa = useRef(false);
  const [actual, setActual] = useState(0);
  const posiciones = Math.max(1, total - useVisibles(pista) + 1);
  const ir = useCallback((i: number) => {
    const el = pista.current, destino = ((i % posiciones) + posiciones) % posiciones;
    const tarjeta = el?.children[destino] as HTMLElement | undefined;
    if (el && tarjeta) el.scrollTo({ left: tarjeta.offsetLeft - el.offsetLeft, behavior: "smooth" });
    setActual(destino);
  }, [posiciones]);
  useEffect(() => {
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const reloj = setInterval(() => { if (!pausa.current) ir(actual + 1); }, INTERVALO_MS);
    return () => clearInterval(reloj);
  }, [actual, ir]);
  return { pista, pausa, actual: Math.min(actual, posiciones - 1), ir, posiciones };
}

export function Resenas() {
  const { pista, pausa, actual, ir, posiciones } = useCarrusel(RESENAS.length);
  const pausar = (si: boolean) => () => { pausa.current = si; };
  const teclas = (e: React.KeyboardEvent) => { if (e.key === "ArrowRight") ir(actual + 1); if (e.key === "ArrowLeft") ir(actual - 1); };
  return (
    <section id="resenas" className={estilos.resenas} aria-labelledby="titulo-resenas"
      onMouseEnter={pausar(true)} onMouseLeave={pausar(false)} onFocus={pausar(true)} onBlur={pausar(false)}>
      <div className={estilos.cabecera}>
        <h2 id="titulo-resenas">Así lo contarían quienes lo usan.</h2>
        <p className={estilos.aviso}><span>Opiniones de ejemplo</span>El prototipo todavía no tiene clientes: estas opiniones son ficticias y usan los datos de prueba. En producción, aquí se muestran reseñas reales de empresas y transportistas.</p>
      </div>
      <ul ref={pista} className={estilos.pista} tabIndex={0} aria-label="Opiniones de ejemplo" onKeyDown={teclas}>
        {RESENAS.map((r) => <Tarjeta key={r.nombre} r={r} />)}
      </ul>
      <div className={estilos.mandos}>
        <button type="button" className={estilos.flecha} aria-label="Opinión anterior" onClick={() => ir(actual - 1)}>←</button>
        <button type="button" className={estilos.flecha} aria-label="Opinión siguiente" onClick={() => ir(actual + 1)}>→</button>
        <div className={estilos.puntos}>
          {Array.from({ length: posiciones }, (_, i) => (
            <button key={i} type="button" aria-label={`Ir a la opinión ${i + 1}`} aria-current={i === actual} onClick={() => ir(i)} />
          ))}
        </div>
      </div>
    </section>
  );
}
