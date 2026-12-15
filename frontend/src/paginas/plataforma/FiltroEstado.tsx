import propios from "./Plataforma.module.css";

type Props<E extends string> = {
  rotulo: string;
  opciones: { estado: E; texto: string }[];
  actual: E;
  cambiar: (e: E) => void;
  /** Cuántos hay en cada estado; se muestra entre paréntesis. */
  cuenta: (e: E) => number;
};

/** Pestañas por estado con su contador, para las listas del admin (Aprobaciones, Liquidaciones, Cobros). */
export function FiltroEstado<E extends string>({ rotulo, opciones, actual, cambiar, cuenta }: Props<E>) {
  return (
    <div role="group" aria-label={rotulo} className={propios.pestanas}>
      {opciones.map((p) => (
        <button key={p.estado} type="button" aria-pressed={p.estado === actual} onClick={() => cambiar(p.estado)}>
          {`${p.texto} (${cuenta(p.estado)})`}
        </button>
      ))}
    </div>
  );
}
