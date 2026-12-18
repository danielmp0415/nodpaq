import type { ReactNode } from "react";
import { Link } from "react-router";
import comun from "../paginas/empresa/Pedidos.module.css";
import estilos from "../paginas/plataforma/Plataforma.module.css";

/** Un aviso del panel; se muestra solo si `n` es mayor que cero. `a`: la lista que lo explica. */
export type Aviso = { n: number; titulo: string; detalle?: ReactNode; a: string; accion: string };

/** «Requiere tu atención», común a los tres paneles. */
export function RequiereAtencion({ avisos }: { avisos: Aviso[] }) {
  const vigentes = avisos.filter((a) => a.n > 0);
  return (
    <section className={`${comun.tarjeta} ${estilos.tarjeta}`}>
      <h2>Requiere tu atención</h2>
      {vigentes.length === 0 ? <p className={estilos.nota}>Todo al día.</p> : (
        <ul className={estilos.atencion}>
          {vigentes.map((a) => (
            <li key={a.titulo}>
              <div><strong>{a.titulo}</strong><span className={estilos.nota}>{a.detalle}</span></div>
              <Link to={a.a} className={comun.enlace}>{a.accion}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
