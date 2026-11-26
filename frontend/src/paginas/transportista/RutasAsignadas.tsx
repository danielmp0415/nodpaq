import { Link } from "react-router";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import cabecera from "../../componentes/Encabezado.module.css";
import { estadoRuta, Insignia } from "../../componentes/Insignia";
import { codigoRuta, fechaCorta, hora, km } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "./Rutas.module.css";

export function EstadoRuta({ r }: { r: RutaDTO }) {
  return (
    <>
      <Insignia {...estadoRuta(r)} />
      {r.estadoOperativo === "EN_CURSO" && <span className={comun.tenue}>{`${r.progreso.hechas} de ${r.progreso.total} paradas`}</span>}
    </>
  );
}

const Fila = ({ r }: { r: RutaDTO }) => (
  <tr>
    <td className={comun.mono}>{codigoRuta(r.id)}</td>
    <td className={comun.mono}>{`${fechaCorta(r.fechaRecogida)} · ${hora(r.horaSalida)}`}</td>
    <td className={comun.mono}>{r.placa}</td>
    <td>{r.conductor?.nombre ?? "Sin conductor"}</td>
    <td className={comun.mono}>{r.progreso.total}</td>
    <td className={comun.mono}>{km(r.distanciaTotalKm)}</td>
    <td><EstadoRuta r={r} /></td>
    <td className={comun.derecha}><Link to={`/transportista/rutas/${r.id}`} className={comun.enlace}>Ver ruta</Link></td>
  </tr>
);

// RF-05.3: las rutas de la empresa, con su camión y conductor.
export function RutasAsignadas() {
  const { datos, error, recargar } = useDatos(() => listarRutas(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  return (
    <div className={comun.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Rutas asignadas</h1><p>Las rutas de tu empresa, con su camión y conductor.</p></div>
      </header>
      {datos.length === 0 ? <p>No hay rutas asignadas.</p> : (
        <div className={`${comun.tarjeta} ${estilos.seccion}`}>
          <table className={comun.tabla} aria-label="Rutas asignadas">
            <thead><tr><th>Ruta</th><th>Salida</th><th>Camión</th><th>Conductor</th><th>Paradas</th><th>Distancia</th><th>Estado</th><th><span hidden>Acciones</span></th></tr></thead>
            <tbody>{datos.map((r) => <Fila key={r.id} r={r} />)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
