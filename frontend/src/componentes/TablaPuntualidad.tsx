import type { ReactNode } from "react";
import type { FilaPuntualidad, Puntualidad } from "../api/tipos";
import { nombreMes, porcentaje } from "../lib/formato";
import { plural } from "../lib/texto";
import comun from "../paginas/empresa/Pedidos.module.css";
import estilos from "../paginas/transportista/Rutas.module.css";

/** "El 94 % de las 18 entregas de noviembre llegó a tiempo…" */
export const textoPuntualidad = ({ entregas, puntualidad }: Puntualidad, mes: string) =>
  puntualidad === null ? `Sin entregas en ${nombreMes(mes)}.`
    : `A tiempo el ${porcentaje(puntualidad)} de ${plural(entregas, "entrega", "entregas")} de ${nombreMes(mes)} (hasta 30 min después de la hora avisada).`;

type Props = { total: Puntualidad; filas: FilaPuntualidad[]; mes: string; columna: string; nombre?: (f: FilaPuntualidad) => ReactNode };

/** Puntualidad del mes, en total y por conductor o transportista. */
export const TablaPuntualidad = ({ total, filas, mes, columna, nombre = (f) => f.nombre }: Props) => (
  <section className={`${comun.tarjeta} ${estilos.seccion}`}>
    <h2>Puntualidad</h2>
    <p className={estilos.nota}>{textoPuntualidad(total, mes)}</p>
    {filas.length > 0 && (
      <table className={comun.tabla} aria-label="Puntualidad" tabIndex={0}>
        <thead><tr><th>{columna}</th><th>Entregas</th><th>A tiempo</th></tr></thead>
        <tbody>
          {filas.map((f) => <tr key={f.id}><td>{nombre(f)}</td><td className={comun.mono}>{f.entregas}</td><td className={comun.mono}>{f.puntualidad === null ? "—" : porcentaje(f.puntualidad)}</td></tr>)}
        </tbody>
      </table>
    )}
  </section>
);
