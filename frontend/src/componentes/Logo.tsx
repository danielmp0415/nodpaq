import type { CSSProperties } from "react";
import { LETRAS_FULLROAD, PIEZAS_CAMION } from "../assets/marca/trazos";
import estilos from "./Logo.module.css";

type Props = { animado?: boolean; className?: string };

const orden = (i: number) => ({ "--i": i }) as CSSProperties;

// Logo FullRoad en línea: toma el color del texto que lo rodea. Con `animado`, al montarse
// el camión se arma pieza por pieza y luego sube cada letra (2.2 s, una sola vez).
export function Logo({ animado = false, className }: Props) {
  const clases = [estilos.logo, animado && estilos.animado, className].filter(Boolean).join(" ");
  return (
    <svg className={clases} viewBox="0 0 1406 275" role="img" aria-label="FullRoad" fill="currentColor">
      {PIEZAS_CAMION.map((d, i) => <path key={d} className={estilos.pieza} style={orden(i)} d={d} />)}
      {LETRAS_FULLROAD.map((d, i) => <path key={d} className={estilos.letra} style={orden(i)} d={d} />)}
    </svg>
  );
}
