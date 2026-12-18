import type { ReactNode } from "react";
import { Link } from "react-router";
import type { PanelPlataformaDTO } from "../../api/admin";
import { decimal1, nombreMes, porcentaje } from "../../lib/formato";
import { plural } from "../../lib/texto";
import comun from "../empresa/Pedidos.module.css";
import estilos from "../transportista/Rutas.module.css";

type Props = { p: PanelPlataformaDTO; mes: string };

const Metrica = ({ rotulo, valor, children }: { rotulo: string; valor: number | null; children: ReactNode }) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}>
    <p className={estilos.rotulo}>{rotulo}</p><p className={estilos.grande}>{valor === null ? "—" : porcentaje(valor)}</p><p className={estilos.nota}>{children}</p>
  </div>
);

const fraccion = (parte: number, total: number) => (total === 0 ? null : parte / total);

/** Puntualidad, entregas fallidas (de las intentadas) y cancelaciones (de los pedidos creados en el mes). */
export function MetricasDeCalidad({ p, mes }: Props) {
  const contar = (...estados: string[]) => p.pedidosPorEstado.filter((e) => estados.includes(e.estado)).reduce((s, e) => s + e.n, 0);
  const fallidas = contar("EN_DEVOLUCION", "DEVUELTO");
  const intentadas = fallidas + contar("ENTREGADO");
  const canceladas = contar("CANCELADO");
  const total = p.pedidosPorEstado.reduce((s, e) => s + e.n, 0);
  const nombre = nombreMes(mes).toUpperCase();
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo={`PUNTUALIDAD DE ${nombre}`} valor={p.puntualidad.puntualidad}>{`${plural(p.puntualidad.entregas, "entrega", "entregas")}; a tiempo, hasta 30 min después de la hora avisada`}</Metrica>
      <Metrica rotulo={`ENTREGAS FALLIDAS DE ${nombre}`} valor={fraccion(fallidas, intentadas)}>{`${fallidas} de ${plural(intentadas, "pedido", "pedidos")} con entrega intentada`}</Metrica>
      <Metrica rotulo={`CANCELACIONES DE ${nombre}`} valor={fraccion(canceladas, total)}>{`${canceladas} de ${plural(total, "pedido creado", "pedidos creados")} ese mes`}</Metrica>
    </div>
  );
}

/** Transportistas con entregas en el mes, del mejor al peor puntaje. */
export const Ranking = ({ p, mes }: Props) => (
  <section className={`${comun.tarjeta} ${estilos.seccion}`}>
    <h2>Ranking de transportistas</h2>
    <p className={estilos.nota}>{`Puntaje de ${nombreMes(mes)}: mitad calificación de los clientes, mitad puntualidad. Sin calificaciones, solo puntualidad.`}</p>
    {p.ranking.length === 0 ? <p className={comun.tenue}>{`Sin entregas en ${nombreMes(mes)}.`}</p> : (
      <table className={comun.tabla} aria-label="Ranking de transportistas" tabIndex={0}>
        <thead><tr><th>Puesto</th><th>Transportista</th><th>Puntaje</th><th>Calificación</th><th>A tiempo</th><th>Entregas</th></tr></thead>
        <tbody>
          {p.ranking.map((t, i) => (
            <tr key={t.id}>
              <td className={comun.mono}>{i + 1}</td>
              <td><Link to={`/plataforma/aprobaciones/${t.id}`} className={comun.enlace}>{t.nombre}</Link></td>
              <td className={comun.mono}>{Math.round(t.puntaje * 100)}</td>
              <td className={comun.mono}>{t.calificacion === null ? "—" : decimal1(t.calificacion)}</td>
              <td className={comun.mono}>{t.puntualidad === null ? "—" : porcentaje(t.puntualidad)}</td>
              <td className={comun.mono}>{t.entregas}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </section>
);
