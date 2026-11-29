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
import estilos from "./DetallePedido.module.css";

/** El pedido que cargó el detalle, para las pestañas (Resumen, Plan de ruta, Recibo). */
export const usePedido = () => useOutletContext<PedidoDTO>();

type PropsFila = { rotulo: string; children: ReactNode; className?: string };
export const Fila = ({ rotulo, children, className = "" }: PropsFila) => (
  <div className={`${estilos.fila} ${className}`}><span>{rotulo}</span><span className={estilos.valor}>{children}</span></div>
);

function Encabezado({ pedido }: { pedido: PedidoDTO }) {
  const estado = estadoPedido(pedido.estado);
  const lista = useBases().pedidos;
  const base = `${lista}/${pedido.id}`;
  return (
    <div className={estilos.cabecera}>
      <nav className={estilos.migas}><Link to={lista}>Pedidos</Link><span>›</span><span className={estilos.codigo}>{codigoPedido(pedido.id)}</span></nav>
      <header className={estilos.encabezado}>
        <div className={estilos.titulo}>
          <h1>{codigoPedido(pedido.id)}</h1>
          <Insignia tono={estado.tono} texto={estado.texto} />
          <p>{trayecto(pedido)}</p>
        </div>
        <Precio precio={pedido.precioCotizado} estado={pedido.estado} />
      </header>
      <Pestanas items={[{ texto: "Resumen", a: base }, { texto: "Plan de ruta", a: `${base}/ruta` }, { texto: "Recibo", a: `${base}/recibo` }]} />
    </div>
  );
}

// 09a–09c: encabezado común y la pestaña elegida. Un 404 (pedido ajeno) no es un error genérico.
export function DetallePedido() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => nuloSi(404, obtenerPedido(id)).then((pedido) => ({ pedido })), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  if (!datos.pedido) return <PedidoNoEncontrado />;
  return (
    <div className={estilos.pagina}>
      <Encabezado pedido={datos.pedido} />
      <Outlet context={datos.pedido} />
    </div>
  );
}
