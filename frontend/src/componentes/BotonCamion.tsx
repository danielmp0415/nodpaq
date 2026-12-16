import { Check, Package } from "lucide-react";
import type { ReactNode } from "react";
import estilos from "./BotonCamion.module.css";

export type FaseCamion = "inicio" | "cargando" | "sale" | "listo";

type Props = {
  texto: string; monto?: string; fase: FaseCamion; rotulo: string;
  confirmacion: { titulo: string; detalle: string; etiqueta: string; codigo: string } | null;
  pie?: ReactNode;
};

const Cabina = () => (
  <svg className={estilos.cabina} viewBox="0 0 70 62" aria-hidden="true">
    <path d="M4 10h34c4 0 7 2 9 5l12 17c1.5 2 2 4 2 6v14c0 2-1.5 3.5-3.5 3.5H4z" fill="#f7f4ee" stroke="#d9d4c8" />
    <path d="M40 16h3.5c2.2 0 4 1 5.2 2.8l8 12.2H40z" fill="#2c3140" />
    <path d="M44 19l6 8" stroke="#55607a" strokeWidth="2" />
    <rect x="4" y="38" width="57" height="5" fill="#82031a" />
    <rect x="55" y="47" width="11" height="5" rx="2" fill="#15181e" />
    <circle cx="58" cy="41" r="2.4" fill="#f2c438" />
    <rect x="8" y="2" width="3" height="10" rx="1.5" fill="#8a93a8" />
  </svg>
);

function Confirmacion({ c }: { c: NonNullable<Props["confirmacion"]> }) {
  return (
    <div className={estilos.confirmacion}>
      <span className={estilos.check}><Check size={20} strokeWidth={3} /></span>
      <span><b>{c.titulo}</b><small>{c.detalle}</small></span>
      <span className={estilos.codigo}><span>{c.etiqueta}</span><strong>{c.codigo}</strong></span>
      <span className={estilos.avance}><i /></span>
    </div>
  );
}

// Botón de envío que se vuelve camión: espera al servidor con el motor en marcha, sale con el código del pedido
// y deja la confirmación. Quien lo usa maneja las fases; aquí solo se dibujan.
export function BotonCamion({ texto, monto, fase, rotulo, confirmacion, pie }: Props) {
  return (
    <div className={estilos.escena} data-fase={fase}>
      <span className={estilos.suelo} />
      {confirmacion && <Confirmacion c={confirmacion} />}
      <div className={estilos.camion}>
        <span className={estilos.lineas} aria-hidden="true"><i /><i /><i /></span>
        <button type="submit" className={estilos.remolque} aria-disabled={fase !== "inicio"}>
          <span className={estilos.contenido}>
            <Package size={20} strokeWidth={2} aria-hidden="true" />{texto}
            {monto && <><span className={estilos.separador} aria-hidden="true" /><span className={estilos.monto}>{monto}</span></>}
          </span>
          <span className={estilos.puertas} aria-hidden="true" />
          <span className={estilos.rotulo} aria-hidden="true">{rotulo}</span>
          <span className={estilos.franja} aria-hidden="true" />
        </button>
        <Cabina />
        <span className={`${estilos.rueda} ${estilos.r1}`} /><span className={`${estilos.rueda} ${estilos.r2}`} /><span className={`${estilos.rueda} ${estilos.r3}`} />
        <span className={estilos.humo} aria-hidden="true" />
      </div>
      {pie}
    </div>
  );
}
