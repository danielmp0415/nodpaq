import { useState } from "react";
import { Link } from "react-router";
import { listarTransportistas, type EstadoTransportista, type TransportistaDTO } from "../../api/admin";
import { Campo } from "../../componentes/Campo";
import cabecera from "../../componentes/Encabezado.module.css";
import { fechaCorta } from "../../lib/formato";
import { contiene } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import { FiltroEstado } from "./FiltroEstado";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

const PESTANAS: { estado: EstadoTransportista; texto: string }[] = [
  { estado: "PENDIENTE", texto: "Pendientes" },
  { estado: "APROBADO", texto: "Aprobados" },
  { estado: "RECHAZADO", texto: "Rechazados" },
  { estado: "SUSPENDIDO", texto: "Suspendidos" },
];

const Fila = ({ t }: { t: TransportistaDTO }) => (
  <tr>
    <td><strong>{t.razonSocial}</strong></td>
    <td className={comun.mono}>{t.rnc}</td>
    <td>{t.contacto}</td>
    <td>{t.correo}</td>
    <td className={comun.mono}>{t.camiones}</td>
    <td className={comun.mono}>{t.calificacion === null ? "—" : `★ ${t.calificacion.toFixed(1)}`}</td>
    <td className={comun.mono}>{fechaCorta(t.creadoEn)}</td>
    <td className={comun.derecha}><Link to={`/plataforma/aprobaciones/${t.id}`} className={comun.enlace}>{t.estado === "PENDIENTE" ? "Revisar" : "Ver"}</Link></td>
  </tr>
);

function Tabla({ lista }: { lista: TransportistaDTO[] }) {
  if (lista.length === 0) return <p className={propios.nota}>No hay transportistas en este estado.</p>;
  return (
    <table className={comun.tabla} aria-label="Transportistas">
      <thead><tr><th>Nombre</th><th>RNC</th><th>Contacto</th><th>Correo</th><th>Camiones</th><th>Calificación</th><th>Solicitud</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
      <tbody>{lista.map((t) => <Fila key={t.id} t={t} />)}</tbody>
    </table>
  );
}

// shortcut: trae todos y filtra aquí para contar cada pestaña; filtrar en el backend si pasan de unos cientos.
export function Aprobaciones() {
  const [estado, setEstado] = useState<EstadoTransportista>("PENDIENTE");
  const [busqueda, setBusqueda] = useState("");
  const { datos, error, recargar } = useDatos(() => listarTransportistas(), []);
  const deEstado = (e: EstadoTransportista) => (datos ?? []).filter((t) => t.estado === e && contiene([t.razonSocial, t.rnc, t.contacto], busqueda));
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Transportistas</h1><p>Los transportistas registrados: aprueba a los que esperan revisión y, desde el detalle de uno aprobado, suspéndelo.</p></div></header>
      <Campo etiqueta="Buscar transportista" placeholder="Nombre, RNC o contacto" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <FiltroEstado rotulo="Estado de la solicitud" opciones={PESTANAS} actual={estado} cambiar={setEstado} cuenta={(e) => deEstado(e).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : <div className={comun.tarjeta}><Tabla lista={deEstado(estado)} /></div>}
    </div>
  );
}
