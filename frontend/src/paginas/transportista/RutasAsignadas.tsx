import { useState } from "react";
import { Link } from "react-router";
import type { RutaDTO } from "../../api/rutas";
import cabecera from "../../componentes/Encabezado.module.css";
import { estadoRuta, Insignia } from "../../componentes/Insignia";
import { Paginacion } from "../../componentes/Paginacion";
import { codigoRuta, fechaCorta, hora, km, porcentaje } from "../../lib/formato";
import { cargarRutas } from "../../lib/rutasConIncidencia";
import { ocupacion } from "../../lib/resumenes";
import { useBases } from "../../lib/bases";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "./Rutas.module.css";
import { Cargando } from "../../componentes/Cargando";

function EstadoRuta({ r, incidente }: { r: RutaDTO; incidente: boolean }) {
  return (
    <>
      <Insignia {...estadoRuta({ ...r, incidenciaAbierta: incidente })} />
      {r.estadoOperativo === "EN_CURSO" && <span className={comun.tenue}>{`${r.progreso.hechas} de ${r.progreso.total} paradas`}</span>}
    </>
  );
}

function Fila({ r, incidente }: { r: RutaDTO; incidente: boolean }) {
  const { rutas: base, plataforma } = useBases();
  const ocup = ocupacion(r);
  return (
  <tr>
    <td className={comun.mono}>{codigoRuta(r.id)}</td>
    <td className={comun.mono}>{`${fechaCorta(r.fechaRecogida)} · ${hora(r.horaSalida)}`}</td>
    <td className={comun.mono}>{r.placa}</td>
    {plataforma && <td>{r.transportista ? <Link to={`/plataforma/aprobaciones/${r.transportista.id}`} className={comun.enlace}>{r.transportista.nombre}</Link> : "—"}</td>}
    <td>{r.conductor?.nombre ?? "Sin conductor"}</td>
    <td className={comun.mono}>{`${r.progreso.total} paradas · ${km(r.distanciaTotalKm)}`}</td>
    <td><meter className={estilos.barra} min={0} max={1} value={ocup} aria-label={`Ocupación ${porcentaje(ocup)}`} /></td>
    <td><EstadoRuta r={r} incidente={incidente} /></td>
    <td className={comun.derecha}><Link to={`${base}/${r.id}`} className={comun.enlace}>Ver ruta</Link></td>
  </tr>
  );
}

type PropsTabla = { rutas: RutaDTO[]; conIncidencia?: Set<number>; vacio?: string; rotulo?: string };

const POR_PAGINA = 10;

/** Tabla de rutas, de 10 en 10; los paneles y las listas la comparten. `conIncidencia`: ids de rutas con incidencia abierta (INCIDENCIA en el estado). */
export function TablaRutas({ rutas, conIncidencia, vacio = "No hay rutas asignadas.", rotulo = "Rutas asignadas" }: PropsTabla) {
  const [pagina, setPagina] = useState(1);
  const { plataforma } = useBases();
  if (rutas.length === 0) return <p>{vacio}</p>;
  const actual = Math.min(pagina, Math.ceil(rutas.length / POR_PAGINA)); // si la lista se achica al recargar
  return (
    <>
      <table className={comun.tabla} aria-label={rotulo}>
        <thead><tr><th>Ruta</th><th>Salida</th><th>Camión</th>{plataforma && <th>Transportista</th>}<th>Conductor</th><th>Recorrido</th><th>Ocupación</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{rutas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA).map((r) => <Fila key={r.id} r={r} incidente={conIncidencia?.has(r.id) ?? false} />)}</tbody>
      </table>
      <Paginacion pagina={actual} total={rutas.length} porPagina={POR_PAGINA} ir={setPagina} />
    </>
  );
}

// RF-05.3: las rutas de la empresa, con su camión y conductor.
export function RutasAsignadas() {
  const { plataforma } = useBases();
  const { datos, error, recargar } = useDatos(() => cargarRutas(plataforma), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const rutas = plataforma ? datos.rutas : datos.rutas.filter((r) => r.estadoOperativo !== "COMPLETADA");
  return (
    <div className={comun.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>{plataforma ? "Rutas" : "Rutas de la empresa"}</h1><p>{plataforma ? "Todas las rutas de la plataforma, con su camión y su conductor." : "Todas las rutas de la empresa, con su camión y su conductor."}</p></div>
      </header>
      <div className={`${comun.tarjeta} ${estilos.seccion}`}><h2>{plataforma ? "Todas las rutas" : "Próximas y en curso"}</h2><TablaRutas rutas={rutas} conIncidencia={datos.conIncidencia} /></div>
    </div>
  );
}
