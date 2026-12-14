import { Truck } from "lucide-react";
import type { CSSProperties } from "react";
import estilos from "./LineaEstado.module.css";

export type Paso = { texto: string; detalle?: string | null | false };
type Props = { pasos: readonly Paso[]; actual: number };

// Dónde va el camión sobre la carretera, de 0 (primer poste) a 100 (último). En un paso intermedio
// queda un poco pasado su poste: ya salió de ahí y va camino al siguiente. Cancelado (-1): al inicio.
export function avance(actual: number, total: number) {
  if (actual <= 0 || total < 2) return 0;
  if (actual >= total - 1) return 100;
  return ((actual + 0.25) * 100) / (total - 1);
}

const claseDe = (i: number, actual: number) => (i < actual ? estilos.hecho : i === actual ? estilos.actual : undefined);

// Línea temporal del pedido: una carretera entre postes KM con el camión en el tramo donde va la carga.
// Solo se mueve al cargar la página (el camión rueda hasta su sitio); sin camión si el pedido se canceló.
export function LineaEstado({ pasos, actual }: Props) {
  const vars = { "--pasos": pasos.length, "--avance": `${avance(actual, pasos.length)}%` } as CSSProperties;
  return (
    <div className={estilos.linea} style={vars}>
      <div className={estilos.carretera} aria-hidden="true">
        <span className={estilos.recorrido} />
        {actual >= 0 && <Truck className={estilos.camion} size={24} strokeWidth={2} />}
      </div>
      <ol className={estilos.pasos}>
        {pasos.map((s, i) => (
          <li key={s.texto} className={claseDe(i, actual)} aria-current={i === actual ? "step" : undefined}>
            <span className={estilos.poste}>{`KM ${i + 1}`}</span>
            {s.texto}
            <small>{s.detalle}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
