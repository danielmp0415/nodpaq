import type { ParadaPlan } from "../api/tipos";
import { hora } from "../lib/formato";
import { estadoParada, Insignia } from "./Insignia";
import estilos from "./ListaParadas.module.css";

const titulo = (p: ParadaPlan) =>
  p.tipo === "RECOGIDA" ? (p.propia ? "Recogida de tu pedido" : "Recogida · otra empresa") : p.propia ? "Entrega de tu pedido" : "Entrega · otra empresa";

// Las paradas ajenas llegan sin dirección (y con coordenadas aproximadas): no se muestra nada de ellas.
// `enCurso`: la ruta ya salió (EN_CURSO o COMPLETADA); antes no hay HECHA/AHORA/PENDIENTE.
export function ListaParadas({ paradas, enCurso }: { paradas: ParadaPlan[]; enCurso: boolean }) {
  const siguiente = paradas.findIndex((p) => !p.completadaEn);
  return (
    <>
      <ol className={estilos.lista} aria-label="Paradas">
        {paradas.map((p, i) => {
          const estado = estadoParada({ hecha: p.completadaEn !== null }, i === siguiente);
          return (
            <li key={p.orden} className={p.propia ? estilos.propia : undefined}>
              <span className={estilos.numero}>{i + 1}</span>
              <div className={estilos.texto}><strong>{titulo(p)}</strong>{p.direccion && <span>{p.direccion}</span>}</div>
              {enCurso && <Insignia tono={estado.tono} texto={estado.texto} />}
              <span className={estilos.hora}>{p.horaEstimada ? hora(p.horaEstimada) : "—"}</span>
            </li>
          );
        })}
      </ol>
      <p className={estilos.nota}>Las paradas de otras empresas no muestran datos comerciales.</p>
    </>
  );
}
