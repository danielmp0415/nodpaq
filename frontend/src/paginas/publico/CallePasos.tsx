import { useEffect, useRef, type RefObject } from "react";
import { PIEZAS_CAMION } from "../../assets/marca/trazos";
import { MotorCalle, puedeMedir } from "./motorCalle";
import estilos from "./CallePasos.module.css";

// Calle de asfalto que recorre los «Tres pasos»: corre por detrás de las fotos, avanza con el scroll y
// retrocede al subir; un camión de FullRoad va en la punta. Es decorativa: aria-hidden.
// Los ids de máscaras y filtros son fijos porque la landing tiene una sola calle.

const NEGRO = "#1d1f23";

function Defs() {
  return (
    <defs>
      <filter id="calle-difuso" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3" /></filter>
      <filter id="calle-sombra" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow data-capa="sombra" dx="0" dy="8" stdDeviation="9" floodColor="#15181e" floodOpacity="0.14" />
      </filter>
      <linearGradient data-capa="degradado" id="calle-degradado" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.05" stopColor="#fff" />
        <stop offset="0.95" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <mask id="calle-desvanecer" maskUnits="userSpaceOnUse"><rect data-capa="fondo" fill="url(#calle-degradado)" /></mask>
      <mask id="calle-mascara" maskUnits="userSpaceOnUse"><path data-capa="mascara" fill="none" stroke="#fff" /></mask>
    </defs>
  );
}

const sombra = { fill: "#15181e", opacity: 0.22, filter: "url(#calle-difuso)" };
const rueda = { width: 9, height: 3.5, rx: 1.5, fill: "#15181e" };

// Remolque blanco visto desde arriba, con el camión del logo en el techo. Unidades de una calle de 100.
function Remolque() {
  return (
    <g data-capa="remolque">
      <rect x="-58" y="-15" width="120" height="34" rx="6" {...sombra} />
      {[-45, -33].flatMap((x) => [-19.5, 16].map((y) => <rect key={`${x}${y}`} x={x} y={y} {...rueda} />))}
      <rect x="-60" y="-17" width="120" height="34" rx="4" fill="#fbfbfc" stroke="#cfd4dc" strokeWidth="1" />
      <path d="M-42 -17V17M-24 -17V17M-6 -17V17M12 -17V17M30 -17V17M48 -17V17" stroke="#eceef2" strokeWidth="1" />
      <g transform="translate(-14 -11.5) scale(0.0836)" fill="var(--color-marca-rojo-700)">
        {PIEZAS_CAMION.map((d) => <path key={d} d={d} />)}
      </g>
      <rect x="-61" y="-14" width="2.5" height="6" rx="1" fill="#d0142c" /><rect x="-61" y="8" width="2.5" height="6" rx="1" fill="#d0142c" />
    </g>
  );
}

// Cabina roja de la marca: parabrisas oscuro con reflejo, espejos y faros.
function Cabina() {
  return (
    <g data-capa="cabina">
      <rect x="-16" y="-13" width="38" height="30" rx="8" {...sombra} />
      <rect x="6" y="-18.5" width="8" height="3" rx="1.4" fill="#15181e" /><rect x="6" y="15.5" width="8" height="3" rx="1.4" fill="#15181e" />
      <rect x="-18" y="-16" width="36" height="32" rx="8" fill="var(--color-marca-rojo-700)" />
      <rect x="-14" y="-11" width="19" height="22" rx="5" fill="#9e1230" />
      <rect x="8" y="-13" width="7" height="26" rx="3" fill="#1d2430" />
      <rect x="9.5" y="-10.5" width="2" height="9" rx="1" fill="#fff" opacity="0.28" />
      <rect x="8" y="-21" width="3" height="5" rx="1" fill="#15181e" /><rect x="8" y="16" width="3" height="5" rx="1" fill="#15181e" />
      <circle cx="17.2" cy="-11.5" r="1.8" fill="#fff6d1" /><circle cx="17.2" cy="11.5" r="1.8" fill="#fff6d1" />
    </g>
  );
}

export function CallePasos({ seccion }: { seccion: RefObject<HTMLElement | null> }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const lienzo = svg.current, contenedor = seccion.current;
    if (!lienzo || !contenedor || !puedeMedir(lienzo) || typeof ResizeObserver === "undefined") return;
    const motor = new MotorCalle(contenedor, lienzo);
    return () => motor.destruir();
  }, [seccion]);
  return (
    <svg ref={svg} className={estilos.calle} aria-hidden="true" focusable="false">
      <Defs />
      <g mask="url(#calle-desvanecer)">
        <path data-capa="borde" fill="none" stroke={NEGRO} filter="url(#calle-sombra)" />
        <path data-capa="amarilla" fill="none" stroke="var(--color-secondary-500)" />
        <path data-capa="asfalto" fill="none" stroke={NEGRO} />
        <g mask="url(#calle-mascara)"><path data-capa="rayas" fill="none" stroke="#fff" /></g>
        <g data-capa="camion" style={{ display: "none" }}><Remolque /><Cabina /></g>
      </g>
    </svg>
  );
}
