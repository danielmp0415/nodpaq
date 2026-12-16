import { Link } from "react-router";
import { obtenerEvolucionCalificaciones } from "../../api/calificaciones";
import { decimal1 } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import comun from "../empresa/Pedidos.module.css";
import seccion from "../transportista/Rutas.module.css";

const nota = (n: number | null) => (n === null ? "—" : decimal1(n));
const mesCorto = (yyyyMm: string) => {
  const [y, m] = yyyyMm.split("-").map(Number);
  return new Intl.DateTimeFormat("es", { month: "short" }).format(new Date(y, m - 1, 1));
};

/** RF-02.6: cómo evolucionan las notas de cada transportista mes a mes (nota combinada conductor + servicio). */
export function EvolucionCalificaciones() {
  const { datos, error } = useDatos(obtenerEvolucionCalificaciones, []);
  return (
    <section className={`${comun.tarjeta} ${seccion.seccion}`}>
      <h2>Evolución de calificaciones</h2>
      {error && <p role="alert">{error}</p>}
      {datos?.transportistas.length === 0 && <p className={comun.tenue}>Sin calificaciones en los últimos 6 meses.</p>}
      {!!datos?.transportistas.length && (
        <table className={comun.tabla} aria-label="Evolución de calificaciones" tabIndex={0}>
          <thead>
            <tr><th>Transportista</th><th>Calificaciones</th><th>Conductor</th><th>Servicio</th>{datos.meses.map((m) => <th key={m}>{mesCorto(m)}</th>)}</tr>
          </thead>
          <tbody>
            {datos.transportistas.map((t) => (
              <tr key={t.id}>
                <td><Link to={`/plataforma/aprobaciones/${t.id}`} className={comun.enlace}>{t.nombre}</Link></td><td className={comun.mono}>{t.total}</td>
                <td className={comun.mono}>{nota(t.conductor)}</td><td className={comun.mono}>{nota(t.servicio)}</td>
                {t.porMes.map((n, i) => <td key={datos.meses[i]} className={comun.mono}>{nota(n)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
