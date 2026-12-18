import type { ReactNode } from "react";
import { Link, Outlet, useOutletContext, useParams } from "react-router";
import { nuloSi } from "../../api/cliente";
import { obtenerPedido } from "../../api/pedidos";
import type { PedidoDTO } from "../../api/tipos";
import { estadoPedido, Insignia } from "../../componentes/Insignia";
import { Pestanas } from "../../componentes/Pestanas";
import { Precio } from "../../componentes/Precio";
import { codigoPedido } from "../../lib/formato";
import { trayecto } from "../../lib/texto";
import { useBases } from "../../lib/bases";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar, PedidoNoEncontrado } from "../Errores";
import { CancelarPedido } from "./CancelarPedido";
import estilos from "./DetallePedido.module.css";
import { Cargando } from "../../componentes/Cargando";

/** El pedido que cargó el detalle, para las pestañas (Resumen, Plan de ruta, Recibo). */
export const usePedido = () => useOutletContext<PedidoDTO>();

/** Se pegan antes de la recogida o en el camino: un pedido entregado o cancelado ya no las necesita. */
export const admiteEtiquetas = (p: PedidoDTO) => !["ENTREGADO", "EN_DEVOLUCION", "DEVUELTO", "CANCELADO"].includes(p.estado);

const editable = (p: PedidoDTO) => p.estado === "ASIGNADO" || p.estado === "PROGRAMADO";

type PropsFila = { rotulo: string; children: ReactNode; className?: string };
export const Fila = ({ rotulo, children, className = "" }: PropsFila) => (
  <div className={`${estilos.fila} ${className}`}><span>{rotulo}</span><span className={estilos.valor}>{children}</span></div>
);

function Encabezado({ pedido, recargar }: { pedido: PedidoDTO; recargar: () => void }) {
  const estado = estadoPedido(pedido.estado);
  const { pedidos: lista, plataforma } = useBases();
  const base = `${lista}/${pedido.id}`;
  return (
    <div className={estilos.cabecera}>
      <nav className={estilos.migas} aria-label="Ruta de navegación"><Link to={lista}>Pedidos</Link><span>›</span><span className={estilos.codigo}>{codigoPedido(pedido.id)}</span></nav>
      <header className={estilos.encabezado}>
        <div className={estilos.titulo}>
          <h1>{codigoPedido(pedido.id)}</h1>
          <Insignia tono={estado.tono} texto={estado.texto} />
          <p>{trayecto(pedido)}</p>
        </div>
        <div className={estilos.titulo}>
          {!plataforma && editable(pedido) && <Link to={`${base}/editar`} className={estilos.editar}>Editar</Link>}
          {!plataforma && <CancelarPedido pedido={pedido} alCancelar={recargar} />}
          <Precio precio={pedido.precioCotizado} estado={pedido.estado} />
        </div>
      </header>
      <Pestanas items={[
        { texto: "Resumen", a: base }, { texto: "Plan de ruta", a: `${base}/ruta` }, { texto: "Recibo", a: `${base}/recibo` },
        ...(!plataforma && admiteEtiquetas(pedido) ? [{ texto: "Etiquetas", a: `${base}/etiquetas` }] : []),
      ]} />
    </div>
  );
}

// 09a–09c: encabezado común y la pestaña elegida. Un 404 (pedido ajeno) no es un error genérico.
export function DetallePedido() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => nuloSi(404, obtenerPedido(id)).then((pedido) => ({ pedido })), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  if (!datos.pedido) return <PedidoNoEncontrado />;
  return (
    <div className={estilos.pagina}>
      <Encabezado pedido={datos.pedido} recargar={recargar} />
      <Outlet context={datos.pedido} />
    </div>
  );
}
