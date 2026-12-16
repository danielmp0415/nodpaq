import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Cotizador } from "./Cotizador";
import { Rastreador } from "./Rastreador";
import estilos from "./Pruebalo.module.css";

const PESTANAS = [
  { clave: "cotizar", texto: "Cotizar un envío" },
  { clave: "rastrear", texto: "Rastrear un pedido" },
] as const;
type Clave = (typeof PESTANAS)[number]["clave"];

// La pastilla blanca se desliza (y cambia de ancho) hasta la pestaña elegida. La primera medida va sin transición.
function usePastilla(activa: Clave) {
  const lista = useRef<HTMLDivElement>(null);
  const [estilo, setEstilo] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const medir = (animar: boolean) => {
      const b = lista.current?.querySelector<HTMLElement>(`[data-clave="${activa}"]`);
      if (b) setEstilo({ width: b.offsetWidth, transform: `translateX(${b.offsetLeft}px)`, ...(animar ? {} : { transition: "none" }) });
    };
    medir(lista.current?.dataset.medida === "si");
    if (lista.current) lista.current.dataset.medida = "si";
    const alCambiarTamano = () => medir(false);
    window.addEventListener("resize", alCambiarTamano);
    return () => window.removeEventListener("resize", alCambiarTamano);
  }, [activa]);
  return { lista, estilo };
}

function Pestanas({ activa, elegir, id }: { activa: Clave; elegir: (c: Clave) => void; id: string }) {
  const { lista, estilo } = usePastilla(activa);
  // Flechas del teclado entre pestañas, como en cualquier tablist.
  const teclas = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const otra = PESTANAS.find((p) => p.clave !== activa)!.clave;
    elegir(otra);
    lista.current?.querySelector<HTMLElement>(`[data-clave="${otra}"]`)?.focus();
  };
  return (
    <div ref={lista} role="tablist" aria-label="Qué quieres hacer" className={estilos.pestanas} onKeyDown={teclas}>
      <span className={estilos.deslizante} style={estilo} aria-hidden="true" />
      {PESTANAS.map((p) => (
        <button key={p.clave} type="button" role="tab" data-clave={p.clave} id={`${id}-${p.clave}`} aria-selected={activa === p.clave}
          aria-controls={`${id}-panel`} tabIndex={activa === p.clave ? 0 : -1} onClick={() => elegir(p.clave)}>{p.texto}</button>
      ))}
    </div>
  );
}

// Lo que se puede hacer sin crear cuenta: ver cuánto costaría un envío y seguir un pedido.
export function Pruebalo() {
  const [activa, setActiva] = useState<Clave>("cotizar");
  const id = useId();
  return (
    <section id="cotizar" className={estilos.pruebalo}>
      <div className={estilos.encabezado}>
        <h2>Pruébalo sin crear cuenta.</h2>
        <Pestanas activa={activa} elegir={setActiva} id={id} />
      </div>
      <div key={activa} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${activa}`} className={estilos.contenido}>
        {activa === "cotizar" ? <Cotizador /> : <Rastreador />}
      </div>
    </section>
  );
}
