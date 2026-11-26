import type { ButtonHTMLAttributes } from "react";
import estilos from "./Boton.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "secundario"; cargando?: boolean };

export function Boton({ variante = "primario", cargando, children, disabled, ...props }: Props) {
  return (
    <button {...props} className={`${estilos.boton} ${estilos[variante]}`} disabled={disabled || cargando}>
      {cargando ? "Enviando…" : children}
    </button>
  );
}
