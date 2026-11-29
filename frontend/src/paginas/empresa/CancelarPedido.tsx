import { useState } from "react";
import { mensajeDeError } from "../../api/cliente";
import { cancelarPedido } from "../../api/pedidos";
import type { PedidoDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { codigoPedido, moneda, porcentaje } from "../../lib/formato";
import estilos from "./PasarelaPago.module.css";

const TABLA = "Más de 72 h: gratis · 72–48 h: 10 % · 48–24 h: 20 % · 24–12 h: 30 % · menos de 12 h: 40 % · ruta iniciada: 85 %";

type Props = { pedido: PedidoDTO; cargo: NonNullable<PedidoDTO["cargoCancelacion"]>; alCancelar: () => void };

/** Modal de confirmación con el cargo vigente; lo usan el detalle y el menú de la lista de pedidos. */
export function ConfirmarCancelacion({ pedido, cargo, alCancelar, alCerrar }: Props & { alCerrar: () => void }) {
  const toast = useToast();
  const [estado, setEstado] = useState({ cargando: false, error: "" });
  const confirmar = () => {
    setEstado({ cargando: true, error: "" });
    cancelarPedido(pedido.id).then(
      () => { toast(`Pedido ${codigoPedido(pedido.id)} cancelado`); alCancelar(); },
      (e: unknown) => setEstado({ cargando: false, error: mensajeDeError(e) }),
    );
  };
  const texto = cargo.monto === 0
    ? "Cancelar ahora no tiene costo."
    : `Se cobrará un cargo de ${moneda(cargo.monto)} (${porcentaje(cargo.porcentaje)} del precio vigente) en este momento.`;
  return (
    <Modal titulo="Cancelar pedido" abierto alCerrar={alCerrar}>
      <div className={estilos.cuerpo}>
        <p>{texto}</p>
        <p className={estilos.tenue}>{`Según la hora estimada de recogida. ${TABLA}`}</p>
        {estado.error && <p role="alert" className={estilos.error}>{estado.error}</p>}
        <div className={estilos.botones}>
          <Boton variante="secundario" onClick={alCerrar}>Volver</Boton>
          <Boton cargando={estado.cargando} onClick={confirmar}>Confirmar cancelación</Boton>
        </div>
      </div>
    </Modal>
  );
}

// Solo mientras la carga no se haya recogido (el backend manda cargoCancelacion = null cuando ya no se puede).
export function CancelarPedido({ pedido, alCancelar }: { pedido: PedidoDTO; alCancelar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  if (!pedido.cargoCancelacion) return null;
  return (
    <>
      <Boton variante="secundario" onClick={() => setAbierto(true)}>Cancelar pedido</Boton>
      {abierto && <ConfirmarCancelacion pedido={pedido} cargo={pedido.cargoCancelacion} alCancelar={alCancelar} alCerrar={() => setAbierto(false)} />}
    </>
  );
}
