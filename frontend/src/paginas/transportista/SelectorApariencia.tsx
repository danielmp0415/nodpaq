import type { Apariencia, ModeloCamion } from "../../api/tipos";
import { IlustracionCamion } from "../../componentes/IlustracionCamion";
import estilos from "./SelectorApariencia.module.css";

export const COLORES = [
  { nombre: "Amarillo", hex: "#FDBC22" },
  { nombre: "Azul", hex: "#1E6FD9" },
  { nombre: "Rojo", hex: "#D62828" },
  { nombre: "Verde", hex: "#2A9D4B" },
  { nombre: "Naranja", hex: "#F77F00" },
  { nombre: "Morado", hex: "#7B2CBF" },
  { nombre: "Gris", hex: "#6C757D" },
  { nombre: "Negro", hex: "#212529" },
];
const MODELOS: { valor: ModeloCamion; nombre: string }[] = [
  { valor: "carga", nombre: "Camión de carga" },
  { valor: "trailer", nombre: "Tráiler" },
];

type Props = { valor: Apariencia; cambiar: (a: Apariencia) => void };

function ElegirModelo({ valor, cambiar }: Props) {
  return (
    <fieldset className={estilos.grupo}>
      <legend>Ilustración</legend>
      <div className={estilos.modelos}>
        {MODELOS.map((m) => (
          <label key={m.valor} className={estilos.modelo}>
            <input type="radio" name="modelo" checked={valor.modelo === m.valor} onChange={() => cambiar({ ...valor, modelo: m.valor })} />
            <IlustracionCamion modelo={m.valor} color={valor.color} />
            <span>{m.nombre}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// 8 colores fijos y el selector nativo del navegador para cualquier otro.
function ElegirColor({ valor, cambiar }: Props) {
  const color = valor.color.toUpperCase();
  const propio = !COLORES.some((c) => c.hex === color);
  return (
    <fieldset className={estilos.grupo}>
      <legend>Color</legend>
      <div className={estilos.colores}>
        {COLORES.map((c) => (
          <label key={c.hex} className={estilos.muestra} style={{ background: c.hex }} title={c.nombre}>
            <input type="radio" name="color" aria-label={c.nombre} checked={color === c.hex} onChange={() => cambiar({ ...valor, color: c.hex })} />
          </label>
        ))}
        <label className={`${estilos.otro} ${propio ? estilos.elegido : ""}`}>
          <input type="color" value={color.toLowerCase()} onChange={(e) => cambiar({ ...valor, color: e.target.value.toUpperCase() })} />
          Otro color
        </label>
      </div>
    </fieldset>
  );
}

export function SelectorApariencia(props: Props) {
  return (
    <>
      <ElegirModelo {...props} />
      <ElegirColor {...props} />
    </>
  );
}
