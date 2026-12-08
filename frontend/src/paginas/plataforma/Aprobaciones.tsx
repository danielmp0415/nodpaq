import { useState } from "react";
import { Link } from "react-router";
import { listarTransportistas, type EstadoTransportista, type TransportistaDTO } from "../../api/admin";
import cabecera from "../../componentes/Encabezado.module.css";
import { fechaCorta } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";

const PESTANAS: { estado: EstadoTransportista; texto: string }[] = [
  { estado: "PENDIENTE", texto: "Pendientes" },
  { estado: "APROBADO", texto: "Aprobados" },
  { estado: "RECHAZADO", texto: "Rechazados" },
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
    <td className={comun.derecha}><Link to={`/plataforma/aprobaciones/${t.id}`} className={comun.enlace}>Revisar</Link></td>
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

export function Aprobaciones() {
  const [estado, setEstado] = useState<EstadoTransportista>("PENDIENTE");
  const { datos, error, recargar } = useDatos(() => listarTransportistas(estado), [estado]);
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Aprobaciones</h1><p>Transportistas que se registraron y esperan tu revisión.</p></div></header>
      <div role="group" aria-label="Estado de la solicitud" className={propios.pestanas}>
        {PESTANAS.map((p) => (
          <button key={p.estado} type="button" aria-pressed={p.estado === estado} onClick={() => setEstado(p.estado)}>{p.texto}</button>
        ))}
      </div>
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <p>Cargando…</p> : <div className={comun.tarjeta}><Tabla lista={datos} /></div>}
    </div>
  );
}
