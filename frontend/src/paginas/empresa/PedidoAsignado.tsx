import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { obtenerPedido, obtenerRuta } from "../../api/pedidos";
import type { PedidoDTO } from "../../api/tipos";
import { CamionCarga } from "../../componentes/CamionCarga";
import { estadoPedido, Insignia } from "../../componentes/Insignia";
import { insigniaPrecio, textoPrecio } from "../../componentes/Precio";
import { useToast } from "../../componentes/Toast";
import { codigoPedido, codigoRuta, fechaLarga, hora, moneda, ventana } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import estilos from "./NuevoPedido.module.css";
import { Cargando } from "../../componentes/Cargando";

function Horario({ pedido: { horaRecogidaEstimada: estimada, ventanaRecogida: v, ventanaEntrega: e } }: { pedido: PedidoDTO }) {
  if (!estimada || !v) return <p className={estilos.ayuda}>La hora se calcula al cerrar la ruta. Te la enviamos por correo un día antes.</p>;
  return (
    <>
      <div className={estilos.dato}><span>Hora estimada</span><span>{hora(estimada)}</span></div>
      <div className={estilos.dato}><span>Ventana de recogida</span><span>{ventana(v)}</span></div>
      {e && <div className={estilos.dato}><span>Ventana de entrega</span><span>{ventana(e)}</span></div>}
      <p className={estilos.ayuda}>La hora puede moverse dentro de la ventana si otros pedidos se suman a la ruta. Te la confirmamos por correo un día antes.</p>
    </>
  );
}

function Precio({ pedido }: { pedido: PedidoDTO }) {
  return (
    <aside className={`${estilos.tarjeta} ${estilos.lateral}`} aria-label="Resumen del pedido">
      <p className={estilos.rotulo}>PRECIO</p>
      <div className={estilos.precio}><span>{moneda(pedido.precioCotizado)}</span><Insignia tono="secundario" texto={insigniaPrecio(pedido.estado)} /></div>
      <p className={estilos.fijo}>{textoPrecio(pedido.estado)}</p>
      <div className={estilos.dato}><span>Envío individual</span><span>{moneda(pedido.precioIndividual)}</span></div>
      <div className={`${estilos.dato} ${estilos.ahorro}`}><span>Ahorro</span><span>{moneda(pedido.ahorro)}</span></div>
      <div className={estilos.dato}><span>Recogida</span><span>{fechaLarga(pedido.fechaRecogida)}</span></div>
      <Horario pedido={pedido} />
    </aside>
  );
}

const companeros = (n: number) =>
  n === 0 ? "Por ahora tu pedido va solo en el camión." : `Comparte camión con ${n} ${n === 1 ? "pedido" : "pedidos"} de otros clientes.`;

// Toast solo al llegar desde la evaluación recién hecha; se borra el state para que una recarga no lo repita.
function useAvisoCreado(id: number) {
  const toast = useToast();
  const navegar = useNavigate();
  const { pathname, state } = useLocation() as { pathname: string; state: { nuevo?: boolean } | null };
  const nuevo = state?.nuevo === true;
  const mostrado = useRef(false); // StrictMode corre el efecto dos veces antes de que se borre el state
  useEffect(() => {
    if (!nuevo || mostrado.current) return;
    mostrado.current = true;
    toast(`Pedido ${codigoPedido(id)} creado`);
    void navegar(pathname, { replace: true, state: null });
  }, [nuevo, id, toast, navegar, pathname]);
}

// 07b: se carga siempre del backend (también tras recargar 07a).
export function PedidoAsignado() {
  const id = Number(useParams().id);
  const { datos, error } = useDatos(() => Promise.all([obtenerPedido(id), obtenerRuta(id)]), [id]);
  useAvisoCreado(id);
  if (error) return <p role="alert" className={estilos.error}>{error}</p>;
  if (!datos) return <Cargando />;
  const [pedido, plan] = datos;
  const estado = estadoPedido(pedido.estado);
  return (
    <div className={estilos.pagina}>
      <nav className={estilos.migas} aria-label="Ruta de navegación"><Link to="/empresa/pedidos">Pedidos</Link><span>›</span><span className={estilos.mono}>{codigoPedido(id)}</span></nav>
      <header><h1>Pedido asignado</h1><p>Tu pedido ya tiene ruta y camión.</p></header>
      <div className={estilos.columnas}>
        <section className={`${estilos.tarjeta} ${estilos.formulario}`}>
          <Insignia tono={estado.tono} texto={estado.texto} />
          <p className={estilos.asignado}><span className={estilos.mono}>{codigoPedido(id)}</span> va en la ruta <span className={estilos.mono}>{codigoRuta(plan.rutaId)}</span></p>
          <p className={estilos.ayuda}>{companeros(plan.ocupacion.cargas.length - 1)}</p>
          <CamionCarga ocupacion={plan.ocupacion} />
          <div className={estilos.acciones}>
            <Link to={`/empresa/pedidos/${id}`} className={estilos.primario}>Ver plan de ruta</Link>
            <Link to="/empresa/pedidos/nuevo" className={estilos.secundario}>Crear otro pedido</Link>
          </div>
        </section>
        <Precio pedido={pedido} />
      </div>
    </div>
  );
}
