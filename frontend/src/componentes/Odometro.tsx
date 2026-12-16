import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { usePrimeraVez } from "../lib/useAlVer";
import estilos from "./Odometro.module.css";

type Props = { texto: string; animar?: boolean; visible?: boolean; retraso?: number };

// Cada dígito es un rodillo 0-9 (dos vueltas) que gira hasta su valor, como el cuentakilómetros de un camión.
// Los dígitos los dibuja el CSS (::before): el texto real va solo una vez, para lectores de pantalla y pruebas.
export function Odometro({ texto, animar = true, visible = true, retraso = 0 }: Props) {
  const [girado, setGirado] = useState(!animar);
  useEffect(() => {
    if (girado || !visible) return;
    const cuadro = requestAnimationFrame(() => setGirado(true));
    return () => cancelAnimationFrame(cuadro);
  }, [girado, visible]);
  const digitos = [...texto].filter((c) => /\d/.test(c)).length;
  let n = 0;
  return (
    <span className={estilos.odometro}>
      <span className="solo-lector">{texto}</span>
      <span aria-hidden="true" className={estilos.rodillos}>
        {[...texto].map((c, i) => {
          if (!/\d/.test(c)) return <span key={i}>{c}</span>;
          const orden = digitos - 1 - n++; // el último dígito gira primero, como un odómetro
          const vars = { "--d": girado ? 10 + Number(c) : 0, "--retraso": `${retraso + orden * 90}ms` } as CSSProperties;
          return <span key={i} className={estilos.rodillo} style={vars} />;
        })}
      </span>
    </span>
  );
}

const Animar = createContext(true);

/** Las cifras de dentro giran solo la primera vez que se abre `clave` en esta visita (al volver, aparecen quietas). */
export function CifrasAnimadas({ clave, children }: { clave: string; children: ReactNode }) {
  return <Animar.Provider value={usePrimeraVez(clave)}>{children}</Animar.Provider>;
}

/** Cifra de un panel: odómetro que gira al abrir la pantalla y al cambiar el valor. */
export const Cifra = ({ texto }: { texto: string }) => <Odometro texto={texto} animar={useContext(Animar)} />;
