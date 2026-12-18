import { useParams } from "react-router";
import { seguimientoPublico, type SeguimientoPublico } from "../../api/publico";
import { Insignia, estadoPedido } from "../../componentes/Insignia";
import { MapaRuta } from "../../componentes/MapaRuta";
import { hora, ventana } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";

const SIN_PARADAS: never[] = []; // las direcciones no se muestran aquí; estable para que el mapa no se reencuadre

function Detalle({ s }: { s: SeguimientoPublico }) {
  if (s.estado === "EN_DEVOLUCION" || s.estado === "DEVUELTO") return <Fallida s={s} />;
  const [rotulo, valor] = s.entregadoEn ? ["Entregado a las", s.entregadoEn] : ["Entrega estimada", s.horaEstimadaEntrega];
  return (
    <>
      <h1 className={estilos.titulo}>{`Pedido ${s.codigo}`}</h1>
      <p className={estilos.texto}>{`Te lo envía ${s.empresa}`}</p>
      <Insignia {...estadoPedido(s.estado)} />
      {valor && <p className={estilos.texto}>{rotulo} <strong>{hora(valor)}</strong></p>}
      {!s.entregadoEn && s.ventanaEntrega && <p className={estilos.texto}>Ventana de entrega <strong>{ventana(s.ventanaEntrega)}</strong></p>}
      {s.posicion && <MapaRuta paradas={SIN_PARADAS} camion={s.posicion} />}
    </>
  );
}

function Fallida({ s }: { s: SeguimientoPublico }) {
  return (
    <>
      <h1 className={estilos.titulo}>{`Pedido ${s.codigo}`}</h1>
      <Insignia {...estadoPedido(s.estado)} />
      <p className={estilos.texto}>{`No pudimos entregarlo. La carga vuelve a ${s.empresa}; comunícate con ellos para coordinar otro envío.`}</p>
    </>
  );
}

// Enlace que recibe por correo quien va a recibir la carga; vence 24 h después de la entrega.
export function Seguimiento() {
  const token = useParams().token ?? "";
  const { datos, error } = useDatos(() => seguimientoPublico(token), [token]);
  return (
    <MarcoTarjeta ancho="angosta">
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      {datos ? <Detalle s={datos} /> : !error && <p className={estilos.texto}>Cargando…</p>}
    </MarcoTarjeta>
  );
}
