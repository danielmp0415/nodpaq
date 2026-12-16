import { useRef, type CSSProperties } from "react";
import carreteraVacia from "../../assets/landing/carretera-vacia.webp";
import { Odometro } from "../../componentes/Odometro";
import { useAlVer } from "../../lib/useAlVer";
import estilos from "./Landing.module.css";
import propios from "./Problema.module.css";

const DATOS_PROBLEMA = [
  { cifra: "100 %", texto: "de la carga interna se mueve por carretera.", fuente: "PNLog / MEPyD" },
  { cifra: "73 %", texto: "de la flota opera en la informalidad.", fuente: "ANJE, 2021" },
  { cifra: "21 años", texto: "de antigüedad promedio de la flota.", fuente: "ANJE, 2021" },
  { cifra: "3.14 %", texto: "aportó la logística al PIB en 2023.", fuente: "MICM, 2024" },
];

const TITULO = "Pagas el flete completo aunque el camión viaje medio vacío.";
const indice = (i: number) => ({ "--i": i }) as CSSProperties;

// Cada palabra sube dentro de su máscara; los espacios quedan como texto para que el título se lea igual.
const Palabras = ({ texto }: { texto: string }) => texto.split(" ").flatMap((p, i) => [
  ...(i ? [" "] : []), <span key={i} className={propios.palabra}><span style={indice(i)}>{p}</span></span>,
]);

// Al entrar en pantalla, una sola vez: la foto se descubre, el título sube, las líneas se trazan y las cifras giran.
export function Problema() {
  const seccion = useRef<HTMLElement>(null);
  const visto = useAlVer(seccion);
  return (
    <section ref={seccion} className={`${estilos.seccion} ${estilos.dividida} ${propios.problema} ${visto ? propios.visto : ""}`}>
      <div className={propios.marco}><img className={estilos.foto} src={carreteraVacia} alt="Un camión solo en una carretera larga y vacía" loading="lazy" /></div>
      <div className={estilos.texto}>
        <h2><Palabras texto={TITULO} /></h2>
        <dl className={estilos.cifras}>
          {DATOS_PROBLEMA.map((d, i) => (
            <div key={d.cifra} style={indice(i)}>
              <dt><Odometro texto={d.cifra} visible={visto} retraso={650 + i * 140} /></dt>
              <dd>{d.texto}</dd>
              <dd className={estilos.fuente}>Fuente: {d.fuente}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
