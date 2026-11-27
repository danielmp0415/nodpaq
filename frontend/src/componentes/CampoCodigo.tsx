import { Fragment, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import estilos from "./CampoCodigo.module.css";

type Props = { valor: string; alCambiar: (valor: string) => void; etiqueta?: string };

// Una casilla borrada queda como hueco (" ") sin mover las demás; por eso el código es válido solo con /^\d{6}$/.
function useCasillas({ valor, alCambiar }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const repartir = (texto: string) => {
    const digitos = texto.replace(/\D/g, "").slice(0, 6);
    alCambiar(digitos);
    refs.current[Math.min(digitos.length, 5)]?.focus();
  };
  const escribir = (i: number, texto: string) => {
    if (texto.length > 2) return repartir(texto); // autocompletado one-time-code: igual que pegar
    const digito = texto.replace(/\D/g, "").slice(-1);
    const casillas = [...valor.padEnd(6, " ")];
    casillas[i] = digito || " ";
    alCambiar(casillas.join("").trimEnd());
    if (digito) refs.current[i + 1]?.focus();
  };
  const atras = (i: number, e: KeyboardEvent) => {
    if (e.key === "Backspace" && !valor[i]?.trim()) refs.current[i - 1]?.focus();
  };
  const pegar = (e: ClipboardEvent) => {
    e.preventDefault();
    repartir(e.clipboardData.getData("text"));
  };
  return { refs, escribir, atras, pegar };
}

// Seis casillas de un dígito (3 + 3). `valor` son los dígitos escritos (0 a 6; un hueco es " ").
export function CampoCodigo(props: Props) {
  const { refs, escribir, atras, pegar } = useCasillas(props);
  return (
    <div className={estilos.codigo} onPaste={pegar} role="group" aria-label={props.etiqueta ?? "Código de verificación"}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Fragment key={i}>
          {i === 3 && <span className={estilos.guion} aria-hidden="true">–</span>}
          <input
            ref={(el) => { refs.current[i] = el; }}
            autoFocus={i === 0}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Dígito ${i + 1}`}
            value={props.valor[i]?.trim() ?? ""}
            onChange={(e) => escribir(i, e.target.value)}
            onKeyDown={(e) => atras(i, e)}
          />
        </Fragment>
      ))}
    </div>
  );
}
