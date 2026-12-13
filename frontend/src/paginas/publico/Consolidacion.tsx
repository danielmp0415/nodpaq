import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import estilos from "./Consolidacion.module.css";

// Tres pedidos de clientes distintos entran en un camión y salen por una ruta compartida.
// El ancho de cada caja y de su tramo en la barra es proporcional al peso: la barra muestra
// a la vez cuánto se llenó el camión y cómo se reparte el costo.
type Pedido = { cliente: string; peso: string; ancho: number; x: number; origenY: number; color: string; tramo: number; tramoX: number };

const CAPACIDAD = 182; // ancho de la barra de ocupación
const PEDIDOS: readonly Pedido[] = [
  { cliente: "Cliente A", peso: "1.2 t", ancho: 36, x: 266, origenY: 66, color: "var(--color-marca-rojo-700)", tramo: 50, tramoX: 0 },
  { cliente: "Cliente B", peso: "0.8 t", ancho: 24, x: 304, origenY: 210, color: "var(--color-secondary-400)", tramo: 34, tramoX: 50 },
  { cliente: "Cliente C", peso: "2.0 t", ancho: 60, x: 330, origenY: 354, color: "var(--color-primary-600)", tramo: 84, tramoX: 84 },
];
const ORIGEN_X = 92;
const PISO_Y = 236; // borde superior de las cajas ya cargadas
const PARADAS = [{ x: 540, y: 112 }, { x: 600, y: 252 }, { x: 548, y: 400 }];
const RUTA = "M448 252 C 500 252 496 112 540 112 C 584 112 600 190 600 252 C 600 330 584 400 548 400";

const variables = (v: Record<string, string | number>) => v as CSSProperties;

// Arranca la animación la primera vez que el diagrama entra en pantalla.
export function useAlVer(ref: RefObject<Element | null>) {
  // Sin IntersectionObserver (navegadores viejos) se anima al montar.
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || visto) return;
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) { setVisto(true); observador.disconnect(); }
    }, { threshold: 0.35 });
    observador.observe(el);
    return () => observador.disconnect();
  }, [ref, visto]);
  return visto;
}

function Pedidos() {
  return PEDIDOS.map((p, i) => (
    <g key={p.cliente}>
      <circle cx={70} cy={p.origenY + 22} r={7} className={estilos.punto} />
      <text x={60} y={p.origenY - 12} className={estilos.etiqueta}>{p.cliente} · {p.peso}</text>
      <rect className={estilos.caja} x={p.x} y={PISO_Y} width={p.ancho} height={44} rx={5} fill={p.color}
        style={variables({ "--dx": `${ORIGEN_X - p.x}px`, "--dy": `${p.origenY - PISO_Y}px`, "--i": i })} />
    </g>
  ));
}

function Camion() {
  return (
    <g className={estilos.camion}>
      <rect x={258} y={194} width={136} height={90} rx={6} className={estilos.carga} />
      <rect x={396} y={220} width={46} height={64} rx={8} fill="var(--color-marca-rojo-700)" />
      <rect x={412} y={230} width={22} height={20} rx={3} fill="var(--color-base-blanco)" opacity={0.85} />
      <path d="M250 286 H446" className={estilos.chasis} />
      {[288, 360, 420].map((cx) => <circle key={cx} cx={cx} cy={298} r={12} fill="var(--color-neutral-900)" />)}
    </g>
  );
}

function Ocupacion() {
  return (
    <g>
      <text x={258} y={340} className={estilos.etiqueta}>Ocupación</text>
      <text x={440} y={340} textAnchor="end" className={`${estilos.etiqueta} ${estilos.cifra}`}>92 %</text>
      <rect x={258} y={350} width={CAPACIDAD} height={10} rx={5} fill="var(--color-neutral-200)" />
      {PEDIDOS.map((p, i) => (
        <rect key={p.cliente} className={estilos.tramo} x={258 + p.tramoX} y={350} width={p.tramo} height={10} fill={p.color}
          style={variables({ "--i": i })} />
      ))}
    </g>
  );
}

function Ruta() {
  return (
    <g>
      <path d={RUTA} pathLength={1} className={estilos.ruta} />
      {PARADAS.map((s, i) => (
        <g key={s.y} className={estilos.parada} style={variables({ "--i": i })}>
          <circle cx={s.x} cy={s.y} r={13} />
          <text x={s.x} y={s.y + 5} textAnchor="middle">{i + 1}</text>
        </g>
      ))}
    </g>
  );
}

export function Consolidacion() {
  const ref = useRef<HTMLDivElement>(null);
  const visto = useAlVer(ref);
  return (
    <div ref={ref} className={`${estilos.diagrama} ${visto ? estilos.activo : ""}`}>
      <svg viewBox="0 0 640 480" role="img"
        aria-label="Tres pedidos de clientes distintos entran en un mismo camión, que se llena al 92 % y sale por una ruta con tres entregas.">
        <Camion />
        <Pedidos />
        <Ocupacion />
        <Ruta />
        <text x={320} y={458} textAnchor="middle" className={estilos.lema}>Tres pedidos, un camión, una ruta.</text>
      </svg>
    </div>
  );
}
