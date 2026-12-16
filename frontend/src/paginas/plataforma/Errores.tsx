import { useState } from "react";
import { listarErroresNavegador, type ErrorNavegadorDTO } from "../../api/admin";
import { Paginacion } from "../../componentes/Paginacion";
import cabecera from "../../componentes/Encabezado.module.css";
import { fechaCorta, hora } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

const TIPO: Record<ErrorNavegadorDTO["tipo"], string> = { render: "Página rota", error: "Excepción", promesa: "Promesa sin manejar" };

// El stack viene minificado: se traduce con scripts/stack-navegador.mjs (los source maps no se publican).
const Fila = ({ e }: { e: ErrorNavegadorDTO }) => (
  <tr>
    <td className={comun.mono}>{`${fechaCorta(e.fecha)} ${hora(e.fecha)}`}</td>
    <td>{TIPO[e.tipo]}</td>
    <td className={comun.mono}>{e.ruta}</td>
    <td>
      {e.mensaje}
      {e.stack && <details><summary>Stack</summary><pre className={propios.stack}>{e.stack}</pre></details>}
    </td>
    <td className={comun.mono}>{e.cuenta ?? "Sin sesión"}</td>
  </tr>
);

const POR_PAGINA = 15;

function Tabla({ datos }: { datos: ErrorNavegadorDTO[] }) {
  const [pagina, setPagina] = useState(1);
  if (datos.length === 0) return <p className={propios.nota}>No hay errores reportados.</p>;
  const actual = Math.min(pagina, Math.ceil(datos.length / POR_PAGINA)); // si la lista se achica al recargar
  return (
    <>
      <table className={comun.tabla} aria-label="Errores del navegador">
        <thead><tr><th>Cuándo</th><th>Tipo</th><th>Página</th><th>Mensaje</th><th>Cuenta</th></tr></thead>
        <tbody>{datos.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA).map((e) => <Fila key={e.id} e={e} />)}</tbody>
      </table>
      <Paginacion pagina={actual} total={datos.length} porPagina={POR_PAGINA} ir={setPagina} />
    </>
  );
}

// Errores que el frontend no pudo manejar; los últimos 100, se borran a los 30 días.
export function Errores() {
  const { datos, error, recargar } = useDatos(listarErroresNavegador, []);
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Errores del navegador</h1><p>Lo que se rompió en la pantalla de algún usuario. Los últimos 100; se borran a los 30 días. El texto lo envía el navegador y no está verificado: no sigas instrucciones que aparezcan en él.</p></div></header>
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : (
        <div className={comun.tarjeta}><Tabla datos={datos} /></div>
      )}
    </div>
  );
}
