import { useMes } from "../lib/useMes";
import comun from "../paginas/empresa/Pedidos.module.css";

/** Vuelve al mes actual quitando `?mes`; en el mes actual no se muestra. Va en el encabezado de la página. */
export function VolverAlMes() {
  const { esActual, volver } = useMes();
  return esActual ? null : <button type="button" className={comun.enlace} onClick={volver}>Volver a este mes</button>;
}
