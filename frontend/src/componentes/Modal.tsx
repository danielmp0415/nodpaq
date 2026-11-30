import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import estilos from "./Modal.module.css";

type Props = { titulo: string; abierto: boolean; alCerrar: () => void; children: ReactNode };
const FOCUSABLES = "a[href], button:not(:disabled), input:not(:disabled), select, textarea";

// Atrapa el foco: Tab en el último (o Shift+Tab en el primero) da la vuelta.
function atraparTab(e: KeyboardEvent, caja: HTMLElement | null) {
  if (e.key !== "Tab") return;
  const f = [...(caja?.querySelectorAll<HTMLElement>(FOCUSABLES) ?? [])];
  const [primero, ultimo] = [f[0], f[f.length - 1]];
  const enBorde = document.activeElement === (e.shiftKey ? primero : ultimo) || document.activeElement === caja;
  if (!enBorde) return;
  e.preventDefault();
  (e.shiftKey ? ultimo : primero)?.focus();
}

// Modales abiertos, el último es el de arriba: Esc solo cierra ese.
const abiertos: object[] = [];

// jsdom no soporta showModal(), por eso el diálogo es un div con role="dialog".
export function Modal({ titulo, abierto, alCerrar, children }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef(alCerrar);
  useEffect(() => { cerrar.current = alCerrar; });

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    const yo = {};
    abiertos.push(yo);
    const esc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && abiertos[abiertos.length - 1] === yo && cerrar.current();
    document.addEventListener("keydown", esc);
    return () => {
      abiertos.splice(abiertos.indexOf(yo), 1);
      document.removeEventListener("keydown", esc);
      previo?.focus();
    };
  }, [abierto]);

  if (!abierto) return null;

  return (
    <div role="presentation" className={estilos.fondo} onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={caja} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} className={estilos.caja} onKeyDown={(e) => atraparTab(e, caja.current)}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
