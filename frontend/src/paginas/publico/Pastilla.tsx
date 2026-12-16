import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import estilos from "./Landing.module.css";

type Props = { to: string; children: string; grande?: boolean };

// Botón del landing: al pasar el puntero, la flecha sale por la derecha y vuelve a entrar.
export function Pastilla({ to, children, grande = false }: Props) {
  return (
    <Link to={to} className={`${estilos.pastilla} ${estilos.conFlecha} ${grande ? estilos.grande : ""}`}>
      {children}
      <span className={estilos.flecha} aria-hidden="true"><ArrowRight size={grande ? 20 : 18} strokeWidth={2.4} /></span>
    </Link>
  );
}
