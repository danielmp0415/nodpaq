import { useId } from "react";
import estilos from "./Estrellas.module.css";

const NOTAS = [1, 2, 3, 4, 5];

type Props = { etiqueta: string; valor: number; alCambiar: (nota: number) => void };

/** Elegir una nota de 1 a 5 (0 = sin elegir). */
export function ElegirEstrellas({ etiqueta, valor, alCambiar }: Props) {
  const nombre = useId();
  return (
    <fieldset className={estilos.grupo}>
      <legend>{etiqueta}</legend>
      <div className={estilos.opciones}>
        {NOTAS.map((n) => (
          <label key={n} className={n <= valor ? estilos.llena : undefined}>
            <input type="radio" name={nombre} value={n} checked={valor === n} onChange={() => alCambiar(n)} aria-label={`${n} de 5`} />
            <span aria-hidden="true">★</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Nota de solo lectura; acepta promedios (se redondea la cantidad de estrellas, no el texto). */
export function Estrellas({ valor }: { valor: number }) {
  const llenas = Math.round(valor);
  return (
    <span className={estilos.lectura} role="img" aria-label={`${valor} de 5`}>
      {"★".repeat(llenas)}<span className={estilos.vacia}>{"★".repeat(5 - llenas)}</span>
    </span>
  );
}
