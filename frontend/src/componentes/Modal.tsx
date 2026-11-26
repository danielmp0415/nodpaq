import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import estilos from "./Modal.module.css";

type Props = { titulo: string; abierto: boolean; alCerrar: () => void; children: ReactNode };
const FOCUSABLES = "a[href], button:not(:disabled), input:not(:disabled), select, textarea";

// jsdom no soporta showModal(), por eso el diálogo es un div con role="dialog".
export function Modal({ titulo, abierto, alCerrar, children }: Props) {
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    return () => previo?.focus();
  }, [abierto]);

  if (!abierto) return null;

  // Atrapa el foco: Tab en el último (o Shift+Tab en el primero) da la vuelta.
  const alTeclear = (e: KeyboardEvent) => {
    if (e.key === "Escape") return alCerrar();
    if (e.key !== "Tab") return;
    const f = [...(caja.current?.querySelectorAll<HTMLElement>(FOCUSABLES) ?? [])];
    const [primero, ultimo] = [f[0], f[f.length - 1]];
    const enBorde = document.activeElement === (e.shiftKey ? primero : ultimo) || document.activeElement === caja.current;
    if (!enBorde) return;
    e.preventDefault();
    (e.shiftKey ? ultimo : primero)?.focus();
  };

  return (
    <div className={estilos.fondo} onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={caja} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} className={estilos.caja} onKeyDown={alTeclear}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
