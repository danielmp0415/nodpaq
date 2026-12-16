import { Link } from "react-router";
import { listarCalificaciones, type CalificacionListada } from "../api/calificaciones";
import { codigoPedido, fechaCorta } from "../lib/formato";
import { useDatos } from "../lib/useDatos";
import comun from "../paginas/empresa/Pedidos.module.css";
import seccion from "../paginas/transportista/Rutas.module.css";
import { Estrellas } from "./Estrellas";

function Fila({ c, verTodo }: { c: CalificacionListada; verTodo: boolean }) {
  return (
    <tr>
      <td className={comun.mono}>{fechaCorta(c.fecha)}</td>
      {/* Solo la plataforma tiene a dónde ir: el transportista no ve pedidos ni empresas. */}
      <td className={comun.mono}>{verTodo ? <Link to={`/plataforma/pedidos/${c.pedidoId}`} className={comun.enlace}>{codigoPedido(c.pedidoId)}</Link> : codigoPedido(c.pedidoId)}</td>
      {verTodo && <td><Link to={`/plataforma/empresas/${c.empresaId}`} className={comun.enlace}>{c.empresa}</Link></td>}
      <td>{c.conductor}{verTodo && <span className={comun.tenue}><Link to={`/plataforma/aprobaciones/${c.transportistaId}`} className={comun.enlace}>{c.transportista}</Link></span>}</td>
      <td><Estrellas valor={c.notaConductor} /></td>
      <td><Estrellas valor={c.notaServicio} /></td>
      <td>{c.comentario ?? "—"}</td>
    </tr>
  );
}

/** RF-02.6: últimas calificaciones de los clientes. La empresa solo llega cuando quien mira es la plataforma. */
export function ListaCalificaciones() {
  const { datos, error } = useDatos(listarCalificaciones, []);
  const verTodo = datos?.some((c) => c.empresa !== undefined) ?? false;
  return (
    <section className={`${comun.tarjeta} ${seccion.seccion}`}>
      <h2>Calificaciones de clientes</h2>
      {error && <p role="alert">{error}</p>}
      {datos?.length === 0 && <p className={comun.tenue}>Todavía no hay calificaciones.</p>}
      {!!datos?.length && (
        <table className={comun.tabla} aria-label="Calificaciones de clientes" tabIndex={0}>
          <thead><tr><th>Fecha</th><th>Pedido</th>{verTodo && <th>Empresa</th>}<th>Conductor</th><th>Nota conductor</th><th>Nota servicio</th><th>Comentario</th></tr></thead>
          <tbody>{datos.map((c) => <Fila key={c.id} c={c} verTodo={verTodo} />)}</tbody>
        </table>
      )}
    </section>
  );
}
