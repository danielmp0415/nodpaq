import { useFuerzaClave } from "../lib/fuerzaClave";
import estilos from "./MedidorClave.module.css";

const NIVELES = ["Muy débil", "Débil", "Aceptable", "Buena", "Muy fuerte"] as const;

/** Barra de 4 tramos con la fuerza estimada por zxcvbn y un consejo para mejorarla. */
export function MedidorClave({ clave, datos }: { clave: string; datos: (string | undefined)[] }) {
  const fuerza = useFuerzaClave(clave, datos);
  if (!fuerza) return null;
  const consejo = fuerza.puntaje < 3 ? (fuerza.aviso ?? fuerza.sugerencia) : null;
  return (
    <div className={estilos.medidor} data-nivel={fuerza.puntaje} aria-live="polite">
      <div className={estilos.barra} aria-hidden="true">
        {[1, 2, 3, 4].map((t) => <span key={t} className={t <= Math.max(fuerza.puntaje, 1) ? estilos.lleno : undefined} />)}
      </div>
      <p className={estilos.texto}>Seguridad: <strong>{NIVELES[fuerza.puntaje]}</strong>{consejo && <> · {consejo}</>}</p>
    </div>
  );
}
