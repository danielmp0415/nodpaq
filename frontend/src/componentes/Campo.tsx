import { useId, type InputHTMLAttributes } from "react";
import estilos from "./Campo.module.css";

type Props = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; error?: string };

export function Campo({ etiqueta, error, ...inputProps }: Props) {
  const id = useId();
  return (
    <div className={estilos.campo}>
      <label htmlFor={id}>{etiqueta}</label>
      <input {...inputProps} id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      {error && <span id={`${id}-error`} role="alert" className={estilos.error}>{error}</span>}
    </div>
  );
}
