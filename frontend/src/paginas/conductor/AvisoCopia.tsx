import { hora } from "../../lib/formato";
import estilos from "./AvisoCopia.module.css";

/** Sin señal, las pantallas del conductor muestran la última ruta guardada: se avisa de qué hora es. */
export function AvisoCopia({ copiaDe }: { copiaDe: string | null }) {
  return copiaDe && <p role="status" className={estilos.aviso}>{`Sin conexión: datos de las ${hora(copiaDe)}`}</p>;
}
