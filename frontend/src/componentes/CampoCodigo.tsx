import { Fragment, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import estilos from "./CampoCodigo.module.css";

type Props = { valor: string; alCambiar: (valor: string) => void };

// shortcut: borrar una casilla intermedia corre los dígitos siguientes; basta mientras se escribe en orden.
function useCasillas({ valor, alCambiar }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const escribir = (i: number, texto: string) => {
    const digito = texto.replace(/\D/g, "").slice(-1);
    alCambiar(valor.slice(0, i) + digito + valor.slice(i + 1));
    if (digito) refs.current[i + 1]?.focus();
  };
  const atras = (i: number, e: KeyboardEvent) => {
    if (e.key === "Backspace" && !valor[i]) refs.current[i - 1]?.focus();
  };
  const pegar = (e: ClipboardEvent) => {
    e.preventDefault();
    const digitos = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    alCambiar(digitos);
    refs.current[Math.min(digitos.length, 5)]?.focus();
  };
  return { refs, escribir, atras, pegar };
}

// Seis casillas de un dígito (3 + 3). `valor` son los dígitos escritos (0 a 6).
export function CampoCodigo(props: Props) {
  const { refs, escribir, atras, pegar } = useCasillas(props);
  return (
    <div className={estilos.codigo} onPaste={pegar}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Fragment key={i}>
          {i === 3 && <span className={estilos.guion} aria-hidden="true">–</span>}
          <input
            ref={(el) => { refs.current[i] = el; }}
            autoFocus={i === 0}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Dígito ${i + 1}`}
            value={props.valor[i] ?? ""}
            onChange={(e) => escribir(i, e.target.value)}
            onKeyDown={(e) => atras(i, e)}
          />
        </Fragment>
      ))}
    </div>
  );
}
