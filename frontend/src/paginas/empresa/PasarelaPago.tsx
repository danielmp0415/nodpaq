import { useState } from "react";
import { mensajeDeError } from "../../api/cliente";
import { pagarFactura } from "../../api/pedidos";
import { listarTarjetas, nombreTarjeta } from "../../api/tarjetas";
import type { FacturaDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { moneda } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import estilos from "./PasarelaPago.module.css";

type Props = { pedidoId: number; factura: FacturaDTO; alCerrar: () => void; alTerminar: (f: FacturaDTO) => void };

// Se cobra a la tarjeta predeterminada de la empresa; sin ella no hay a qué cobrar.
function TarjetaACobrar({ alCargar }: { alCargar: (hay: boolean) => void }) {
  const { datos, error } = useDatos(() => listarTarjetas().then((ts) => {
    const t = ts.find((x) => x.predeterminada) ?? null;
    alCargar(t !== null);
    return { t };
  }), []);
  if (error) return <p role="alert" className={estilos.error}>{error}</p>;
  if (!datos) return <p className={estilos.tenue}>Cargando tarjeta…</p>;
  if (!datos.t) return <p role="alert" className={estilos.error}>La empresa no tiene tarjeta predeterminada. El administrador la agrega en Perfil › Métodos de pago.</p>;
  return <div className={estilos.dato}><span>Se cobra a</span><span>{nombreTarjeta(datos.t)}</span></div>;
}

// Pasarela simulada: «Simular fallo» deja la factura pendiente para mostrar el flujo de reintento en la demo.
export function PasarelaPago({ pedidoId, factura, alCerrar, alTerminar }: Props) {
  const [estado, setEstado] = useState({ cargando: false, error: "" });
  const [hayTarjeta, setHayTarjeta] = useState(false);
  const intentar = (simularFallo: boolean) => {
    setEstado({ cargando: true, error: "" });
    pagarFactura(pedidoId, simularFallo).then(alTerminar, (e: unknown) => setEstado({ cargando: false, error: mensajeDeError(e) }));
  };
  return (
    <Modal titulo="Pasarela de pago (simulada)" abierto alCerrar={alCerrar}>
      <div className={estilos.cuerpo}>
        <div className={estilos.dato}><span>{`Factura ${factura.numero}`}</span><strong>{moneda(factura.desglose.total)}</strong></div>
        <TarjetaACobrar alCargar={setHayTarjeta} />
        <p className={estilos.tenue}>Prototipo académico: no se procesa ningún pago real.</p>
        {estado.error && <p role="alert" className={estilos.error}>{estado.error}</p>}
        <div className={estilos.botones}>
          <Boton variante="secundario" disabled={estado.cargando || !hayTarjeta} onClick={() => intentar(true)}>Simular fallo</Boton>
          <Boton cargando={estado.cargando} disabled={!hayTarjeta} onClick={() => intentar(false)}>Pagar</Boton>
        </div>
      </div>
    </Modal>
  );
}
