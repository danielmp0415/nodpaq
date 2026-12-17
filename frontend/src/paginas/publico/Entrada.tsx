import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import asfalto from "../../assets/landing/asfalto.webp";
import { GOMA } from "../../assets/marca/goma";
import { LETRAS_FULLROAD, PIEZAS_CAMION } from "../../assets/marca/trazos";
import estilos from "./Entrada.module.css";

export type Fase = "carga" | "entrando" | "lista";

/** Tiempos de la entrada en ms (las pruebas los ponen en 0). */
export const TIEMPOS_ENTRADA = { armado: 2150, abrir: 380, cruce: 1350, asentar: 2000 };

const CLAVE = "fullroad-entrada-vista";
const LOGO = { ancho: 1406, alto: 275 };
// La goma ocupa el lugar de la «o» de Road (índice 5 de las letras), en unidades del logo.
const GOMA_LUGAR = { x: 998, y: 93, lado: 138 };
const ESCALA_GOMA = GOMA_LUGAR.lado / 223;
const HUECO = { x: GOMA_LUGAR.x + 111 * ESCALA_GOMA, y: GOMA_LUGAR.y + 111 * ESCALA_GOMA, r: GOMA.hueco * ESCALA_GOMA + 0.4 };

function debeMostrarse(): boolean {
  try {
    const reducido = typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    return !reducido && !sessionStorage.getItem(CLAVE);
  } catch {
    return false;
  }
}

/** Fase de la entrada del landing: solo la primera vez por pestaña y nunca con «reducir movimiento». */
export function useEntrada() {
  const [fase, setFase] = useState<Fase>(() => (debeMostrarse() ? "carga" : "lista"));
  return { fase, entrar: () => setFase((f) => (f === "carga" ? "entrando" : f)), terminar: () => setFase("lista") };
}

type Piezas = { marca: SVGGElement; hueco: SVGCircleElement; giro: SVGGElement; suelo: SVGImageElement };

/** Coloca cámara, logo y hueco. La cámara escala alrededor del centro de la goma; `apertura` abre el hueco de 0 a 1. */
function colocar(p: Piezas, escala: number, apertura: number) {
  const W = innerWidth, H = innerHeight;
  const k = Math.min(84, Math.max(48, W * 0.07)) / LOGO.alto;
  const tx = (W - LOGO.ancho * k) / 2, ty = (H - LOGO.alto * k) / 2;
  const cx = tx + HUECO.x * k, cy = ty + HUECO.y * k;
  const camara = `translate(${cx} ${cy}) scale(${escala}) translate(${-cx} ${-cy})`;
  const logo = `translate(${tx} ${ty}) scale(${k})`;
  p.marca.setAttribute("transform", `${camara} ${logo}`);
  p.hueco.setAttribute("transform", `${camara} ${logo} translate(${HUECO.x} ${HUECO.y}) scale(${apertura}) translate(${-HUECO.x} ${-HUECO.y})`);
  p.giro.setAttribute("transform", `rotate(${(escala - 1) * 0.6} 111 111)`);
  p.suelo.setAttribute("transform", `translate(${cx} ${cy}) scale(${escala ** 0.22}) translate(${-cx} ${-cy})`);
  return { W, H, r: HUECO.r * k, cx, cy };
}

/** Escala con la que el hueco (un círculo) cubre las cuatro esquinas de la pantalla. */
function escalaFinal({ W, H, r, cx, cy }: ReturnType<typeof colocar>): number {
  return Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - cx, y - cy))) / r * 1.04;
}

/** Corre `paso(t)` con t de 0 a 1 en cada cuadro; devuelve cómo cancelarlo. Con duración 0 termina en seguida. */
function animar(ms: number, paso: (t: number) => void, fin: () => void): () => void {
  if (ms <= 0) { paso(1); fin(); return () => undefined; }
  let cuadro = 0;
  const inicio = performance.now();
  const tic = (ahora: number) => {
    const t = Math.min(1, (ahora - inicio) / ms);
    paso(t);
    if (t < 1) cuadro = requestAnimationFrame(tic);
    else fin();
  };
  cuadro = requestAnimationFrame(tic);
  return () => cancelAnimationFrame(cuadro);
}

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Avisos = { alEntrar: () => void; alTerminar: () => void };

/** El hueco se abre y la cámara cruza la goma (zoom en escala logarítmica). A mitad de camino aparece la web. */
function cruzar(p: Piezas, avisos: Avisos, cancelar: { actual: () => void }) {
  cancelar.actual = animar(TIEMPOS_ENTRADA.abrir, (t) => colocar(p, 1, 1 - (1 - t) ** 3), () => {
    const ln = Math.log(escalaFinal(colocar(p, 1, 1)));
    let avisado = false;
    cancelar.actual = animar(TIEMPOS_ENTRADA.cruce, (t) => {
      colocar(p, Math.exp(ln * suave(t)), 1);
      if (!avisado && t > 0.55) { avisado = true; avisos.alEntrar(); }
    }, () => { if (!avisado) avisos.alEntrar(); avisos.alTerminar(); });
  });
}

type Refs = { [K in keyof Piezas]: RefObject<Piezas[K] | null> };

function useCruce({ marca, giro, hueco, suelo }: Refs, avisos: Avisos) {
  const ultimos = useRef(avisos);
  useEffect(() => { ultimos.current = avisos; });
  useEffect(() => {
    sessionStorage.setItem(CLAVE, "1");
    const p = { marca: marca.current!, hueco: hueco.current!, giro: giro.current!, suelo: suelo.current! };
    colocar(p, 1, 0);
    const cancelar: { actual: () => void } = { actual: () => undefined };
    const reloj = setTimeout(() => cruzar(p, { alEntrar: () => ultimos.current.alEntrar(), alTerminar: () => ultimos.current.alTerminar() }, cancelar), TIEMPOS_ENTRADA.armado);
    return () => { clearTimeout(reloj); cancelar.actual(); };
  }, [marca, giro, hueco, suelo]);
}

const orden = (i: number) => ({ "--i": i }) as CSSProperties;

function Marca({ marca, giro }: Pick<Refs, "marca" | "giro">) {
  return (
    <g ref={marca} fill="currentColor">
      {PIEZAS_CAMION.map((d, i) => <path key={d} className={estilos.pieza} style={orden(i)} d={d} />)}
      {LETRAS_FULLROAD.map((d, i) => (i === 5 ? null : <path key={d} className={estilos.letra} style={orden(i)} d={d} />))}
      <g transform={`translate(${GOMA_LUGAR.x} ${GOMA_LUGAR.y}) scale(${ESCALA_GOMA})`}>
        <g ref={giro}>
          <g className={estilos.goma} fill="none" stroke="currentColor" strokeWidth={GOMA.trazo} strokeLinejoin="round">
            <path d={GOMA.banda} />
            <circle cx={111} cy={111} r={GOMA.circulo} />
          </g>
        </g>
      </g>
    </g>
  );
}

/** Pantalla de entrada: el logo se arma sobre asfalto, la «o» de Road es una goma y la cámara entra por su centro. */
export function Entrada({ alEntrar, alTerminar }: Avisos) {
  const marca = useRef<SVGGElement>(null), giro = useRef<SVGGElement>(null);
  const hueco = useRef<SVGCircleElement>(null), suelo = useRef<SVGImageElement>(null);
  useCruce({ marca, giro, hueco, suelo }, { alEntrar, alTerminar });
  const saltar = () => { alEntrar(); alTerminar(); };
  return (
    <div className={estilos.entrada} data-entrada="">
      <svg className={estilos.lienzo} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="entrada-hueco" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="#fff" />
            <circle ref={hueco} cx={HUECO.x} cy={HUECO.y} r={HUECO.r} fill="#000" />
          </mask>
        </defs>
        <g mask="url(#entrada-hueco)">
          <rect className={estilos.fondo} width="100%" height="100%" />
          <image ref={suelo} href={asfalto} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
        </g>
        <Marca marca={marca} giro={giro} />
      </svg>
      <button type="button" className={estilos.saltar} onClick={saltar}>Saltar intro</button>
    </div>
  );
}
