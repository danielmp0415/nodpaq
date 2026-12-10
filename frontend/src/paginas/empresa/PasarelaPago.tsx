import { useState } from "react";
import { mensajeDeError } from "../../api/cliente";
import { pagarFactura } from "../../api/pedidos";
import { nombreTarjeta } from "../../api/tarjetas";
import type { FacturaDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { moneda } from "../../lib/formato";
import estilos from "./PasarelaPago.module.css";

type Props = { pedidoId: number; factura: FacturaDTO; alCerrar: () => void; alTerminar: (f: FacturaDTO) => void };

// Se cobra a la tarjeta predeterminada de la empresa; sin ella no hay a qué cobrar.
function TarjetaACobrar({ tarjeta }: { tarjeta: FacturaDTO["tarjeta"] }) {
  if (!tarjeta) return <p role="alert" className={estilos.error}>La empresa no tiene tarjeta predeterminada. El administrador la agrega en Perfil › Métodos de pago.</p>;
  return <div className={estilos.dato}><span>Se cobra a</span><span>{nombreTarjeta(tarjeta)}</span></div>;
}

// Pasarela simulada: «Simular fallo» (fuera de producción) deja la factura pendiente para mostrar el reintento en la demo.
export function PasarelaPago({ pedidoId, factura, alCerrar, alTerminar }: Props) {
  const [estado, setEstado] = useState({ cargando: false, error: "" });
  const hayTarjeta = factura.tarjeta !== null;
  const intentar = (simularFallo: boolean) => {
    setEstado({ cargando: true, error: "" });
    pagarFactura(pedidoId, simularFallo).then(alTerminar, (e: unknown) => setEstado({ cargando: false, error: mensajeDeError(e) }));
  };
  return (
    <Modal titulo="Pasarela de pago (simulada)" abierto alCerrar={alCerrar}>
      <div className={estilos.cuerpo}>
        <div className={estilos.dato}><span>{`Factura ${factura.numero}`}</span><strong>{moneda(factura.desglose.total)}</strong></div>
        <TarjetaACobrar tarjeta={factura.tarjeta} />
        <p className={estilos.tenue}>Prototipo académico: no se procesa ningún pago real.</p>
        {estado.error && <p role="alert" className={estilos.error}>{estado.error}</p>}
        <div className={estilos.botones}>
          {!import.meta.env.PROD && <Boton variante="secundario" disabled={estado.cargando || !hayTarjeta} onClick={() => intentar(true)}>Simular fallo</Boton>}
          <Boton cargando={estado.cargando} disabled={!hayTarjeta} onClick={() => intentar(false)}>Pagar</Boton>
        </div>
      </div>
    </Modal>
  );
}
