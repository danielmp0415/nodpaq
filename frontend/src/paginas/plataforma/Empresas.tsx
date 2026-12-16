import { useState } from "react";
import { Link } from "react-router";
import { listarEmpresas, type EmpresaDTO, type EstadoEmpresa } from "../../api/admin";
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

const PESTANAS: { estado: EstadoEmpresa; texto: string }[] = [
  { estado: "ACTIVO", texto: "Activas" },
  { estado: "SUSPENDIDA", texto: "Suspendidas" },
];

const Fila = ({ e }: { e: EmpresaDTO }) => (
  <tr>
    <td><strong>{e.nombreComercial ?? e.nombre}</strong></td>
    <td className={comun.mono}>{e.rnc}</td>
    <td>{e.contacto ?? "—"}</td>
    <td className={comun.mono}>{e.sucursales}</td>
    <td className={comun.mono}>{e.usuarios}</td>
    <td className={comun.mono}>{fechaCorta(e.creadoEn)}</td>
    <td className={comun.derecha}><Link to={`/plataforma/empresas/${e.id}`} className={comun.enlace}>Ver</Link></td>
  </tr>
);

function Tabla({ lista }: { lista: EmpresaDTO[] }) {
  if (lista.length === 0) return <p className={propios.nota}>No hay empresas en este estado.</p>;
  return (
    <table className={comun.tabla} aria-label="Empresas">
      <thead><tr><th>Empresa</th><th>RNC</th><th>Contacto</th><th>Sucursales</th><th>Usuarios</th><th>Registro</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
      <tbody>{lista.map((e) => <Fila key={e.id} e={e} />)}</tbody>
    </table>
  );
}

// Empresas cliente: ver sus datos y usuarios, y suspenderlas (desde el detalle).
export function Empresas() {
  const [estado, setEstado] = useState<EstadoEmpresa>("ACTIVO");
  const [busqueda, setBusqueda] = useState("");
  const { datos, error, recargar } = useDatos(listarEmpresas, []);
  const deEstado = (e: EstadoEmpresa) => (datos ?? []).filter((x) => x.estado === e && contiene([x.nombre, x.nombreComercial, x.rnc, x.contacto], busqueda));
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Empresas</h1><p>Las empresas cliente registradas, sus usuarios y su estado.</p></div></header>
      <Campo etiqueta="Buscar empresa" placeholder="Nombre, RNC o contacto" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <FiltroEstado rotulo="Estado de la empresa" opciones={PESTANAS} actual={estado} cambiar={setEstado} cuenta={(e) => deEstado(e).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : <div className={comun.tarjeta}><Tabla lista={deEstado(estado)} /></div>}
    </div>
  );
}
