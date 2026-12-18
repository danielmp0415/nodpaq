import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import camionFrente from "../../assets/landing/camion-frente.webp";
import carretera from "../../assets/landing/carretera-vacia.webp";
import hero from "../../assets/landing/hero.webp";
import hero1400 from "../../assets/landing/hero-1400.webp";
import estilos from "./HeroTomas.module.css";

type Toma = { foto: string; fotos?: string; rotulo: string; alt: string; movimiento: "acercar" | "avanzar" | "elevar" };

// Tres tomas de la ruta; cada una con su propio movimiento de cámara lento.
export const TOMAS: readonly Toma[] = [
  { foto: hero, fotos: `${hero1400} 1400w, ${hero} 2400w`, rotulo: "La carga, en camino", alt: "Camión rojo de carga en una carretera bajo un cielo despejado", movimiento: "acercar" },
  { foto: carretera, rotulo: "Una sola ruta", alt: "", movimiento: "avanzar" },
  { foto: camionFrente, rotulo: "Varios clientes, un viaje", alt: "", movimiento: "elevar" },
];

/** Duración de cada toma en ms. La marca la barra amarilla de la miniatura: al terminar su animación pasa a la siguiente. */
export const DURACION_TOMA_MS = 4500;
const CAMBIO_MS = 1100; // lo que dura la cortina que sube

/** La toma que sale se queda debajo mientras sube la cortina de la nueva; luego se oculta. */
function useRecorrido() {
  const [actual, setActual] = useState(0);
  const [saliente, setSaliente] = useState<number | null>(null);
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    if (saliente === null) return;
    const t = setTimeout(() => setSaliente(null), CAMBIO_MS + 100);
    return () => clearTimeout(t);
  }, [saliente]);
  const ir = (i: number) => {
    if (i === actual) return;
    setSaliente(actual);
    setActual(i);
  };
  return { actual, saliente, pausado, ir, siguiente: () => ir((actual + 1) % TOMAS.length), alternar: () => setPausado((p) => !p) };
}

const movimientoReducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Fase = "carga" | "entrando" | "lista";

type EstadoToma = { actual: number; saliente: number | null; cambio: boolean };

function claseToma(i: number, { actual, saliente, cambio }: EstadoToma): string {
  const t = TOMAS[i];
  const estado = i === actual ? estilos.activa : i === saliente ? estilos.saliente : "";
  return [estilos.toma, estilos[t.movimiento], estado, i === actual && cambio && estilos.cortina].filter(Boolean).join(" ");
}

/** Barra amarilla de la miniatura actual: al terminar su animación avisa (si está en pausa, la animación también). */
function Avance({ alTerminar }: { alTerminar: () => void }) {
  const barra = useRef<HTMLElement>(null);
  const ultimo = useRef(alTerminar);
  useEffect(() => { ultimo.current = alTerminar; });
  useEffect(() => {
    const el = barra.current!;
    const fin = () => ultimo.current();
    el.addEventListener("animationend", fin);
    return () => el.removeEventListener("animationend", fin);
  }, []);
  return <i ref={barra} className={estilos.avance} style={{ animationDuration: `${DURACION_TOMA_MS}ms` }} />;
}

type PropsMiniaturas = { recorrido: ReturnType<typeof useRecorrido>; avanza: boolean };

function Miniaturas({ recorrido: r, avanza }: PropsMiniaturas) {
  return (
    <div className={estilos.miniaturas}>
      <button type="button" className={estilos.pausa} onClick={r.alternar} aria-label={r.pausado ? "Reanudar el recorrido de fotos" : "Pausar el recorrido de fotos"}>
        {r.pausado ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
      </button>
      {TOMAS.map((t, i) => (
        <button key={t.foto} type="button" className={estilos.miniatura} aria-current={i === r.actual ? "true" : undefined}
          aria-label={`Foto ${i + 1} de ${TOMAS.length}: ${t.rotulo}`} onClick={() => r.ir(i)}>
          <img src={t.foto} srcSet={t.fotos} sizes="160px" alt="" />
          {i === r.actual && avanza && <Avance key={r.actual} alTerminar={r.siguiente} />}
        </button>
      ))}
      <span key={r.actual} className={estilos.rotulo}>{TOMAS[r.actual].rotulo}</span>
    </div>
  );
}

/** Fondo del hero: recorrido de tres tomas con cortina que sube. Con «reducir movimiento» no avanza solo. */
export function HeroTomas({ fase = "lista" }: { fase?: Fase }) {
  const r = useRecorrido();
  const [reducido] = useState(movimientoReducido);
  const avanza = fase === "lista" && !reducido;
  const cambio = r.saliente !== null || r.actual !== 0;
  return (
    <>
      <div className={`${estilos.tomas} ${r.pausado ? estilos.pausado : ""} ${estilos[fase] ?? ""}`}>
        {TOMAS.map((t, i) => (
          <figure key={t.foto} className={claseToma(i, { actual: r.actual, saliente: r.saliente, cambio })}>
            <img src={t.foto} srcSet={t.fotos} sizes="100vw" alt={t.alt} fetchPriority={i === 0 ? "high" : "low"} />
          </figure>
        ))}
      </div>
      <div className={`${estilos.controles} ${r.pausado ? estilos.pausado : ""} ${estilos[fase] ?? ""}`}>
        <Miniaturas recorrido={r} avanza={avanza} />
      </div>
    </>
  );
}
