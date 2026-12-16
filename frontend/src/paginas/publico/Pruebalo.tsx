import { useId, useState } from "react";
import { Cotizador } from "./Cotizador";
import { Rastreador } from "./Rastreador";
import estilos from "./Pruebalo.module.css";

const PESTANAS = [
  { clave: "cotizar", texto: "Cotizar un envío" },
  { clave: "rastrear", texto: "Rastrear un pedido" },
] as const;

// Lo que se puede hacer sin crear cuenta: ver cuánto costaría un envío y seguir un pedido.
export function Pruebalo() {
  const [activa, setActiva] = useState<(typeof PESTANAS)[number]["clave"]>("cotizar");
  const id = useId();
  return (
    <section id="cotizar" className={estilos.pruebalo}>
      <div className={estilos.encabezado}>
        <h2>Pruébalo sin crear cuenta.</h2>
        <div role="tablist" aria-label="Qué quieres hacer" className={estilos.pestanas}>
          {PESTANAS.map((p) => (
            <button key={p.clave} type="button" role="tab" id={`${id}-${p.clave}`} aria-selected={activa === p.clave} aria-controls={`${id}-panel`} onClick={() => setActiva(p.clave)}>{p.texto}</button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${activa}`}>
        {activa === "cotizar" ? <Cotizador /> : <Rastreador />}
      </div>
    </section>
  );
}
