import { useState } from "react";
import { nuloSi } from "../../api/cliente";
import { obtenerFactura } from "../../api/pedidos";
import type { FacturaDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Insignia, type Tono } from "../../componentes/Insignia";
import { useToast } from "../../componentes/Toast";
import { codigoPedido, codigoRuta, decimal1, fechaLarga, hora, km, moneda, porcentaje2 } from "../../lib/formato";
import { trayecto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { Fila, usePedido } from "./DetallePedido";
import { PasarelaPago } from "./PasarelaPago";
import comun from "./DetallePedido.module.css";
import estilos from "./Recibo.module.css";

function Cabecera({ f }: { f: FacturaDTO }) {
  const recogida = [fechaLarga(f.ruta?.fechaRecogida ?? f.pedido.fechaRecogida), ...(f.pedido.horaRecogidaEstimada ? [hora(f.pedido.horaRecogidaEstimada)] : [])].join(" · ");
  return (
    <>
      <div className={estilos.titulo}><span>RECIBO-MANIFIESTO</span><strong>{f.numero}</strong></div>
      <p className={estilos.tenue}>COMPROBANTE DE PRUEBA · SIN VALOR FISCAL</p>
      <div className={estilos.bloque}>
        <Fila rotulo="CLIENTE">{f.empresa.nombre}</Fila>
        <Fila rotulo="RNC">{f.empresa.rnc}</Fila>
        <Fila rotulo="PEDIDO">{codigoPedido(f.pedido.id)}</Fila>
        <Fila rotulo="RUTA">{f.ruta ? `${codigoRuta(f.ruta.id)} · ${f.ruta.placa}` : "—"}</Fila>
        <Fila rotulo="TRAYECTO">{trayecto(f.pedido)}</Fila>
        <Fila rotulo="RECOGIDA">{recogida}</Fila>
        <Fila rotulo="EMITIDO">{`${fechaLarga(f.emitidaEn)} · ${hora(f.emitidaEn)}`}</Fila>
      </div>
    </>
  );
}

const Reparto = ({ d }: { d: FacturaDTO["desglose"] }) => (
  <div className={estilos.bloque}>
    <Fila rotulo="Distancia de tu pedido">{km(d.distanciaPedidoKm)}</Fila>
    <Fila rotulo="Costo total de la ruta">{moneda(d.costoRuta)}</Fila>
    <Fila rotulo="Tu ton-km">{decimal1(d.tonKm)}</Fila>
    <Fila rotulo="Participación">{porcentaje2(d.participacion)}</Fila>
  </div>
);

// Un pedido cancelado solo factura el cargo por cancelar: sin reparto de la ruta ni ahorro.
function Desglose({ d, cancelado }: { d: FacturaDTO["desglose"]; cancelado: boolean }) {
  return (
    <>
      {!cancelado && <Reparto d={d} />}
      <div className={estilos.bloque}>
        <Fila rotulo={cancelado ? "Cargo por cancelación" : "Subtotal"}>{moneda(d.precio)}</Fila>
        <Fila rotulo="ITBIS">{moneda(d.itbis)}</Fila>
        <div className={estilos.total}><span>TOTAL</span><span>{moneda(d.total)}</span><Insignia tono="secundario" texto="FINAL" /></div>
        {!cancelado && <Fila rotulo="Ahorro vs. envío individual" className={comun.ahorro}>{moneda(d.ahorro)}</Fila>}
      </div>
      <p className={estilos.tenue}>Prototipo académico. No procesa pagos reales.</p>
    </>
  );
}

const ESTADOS_PAGO: Record<FacturaDTO["estado"], { tono: Tono; texto: string }> = {
  EMITIDA: { tono: "neutro", texto: "SE COBRA AL COMPLETAR LA RUTA" },
  PAGADA: { tono: "exito", texto: "PAGADA" },
  PENDIENTE_PAGO: { tono: "peligro", texto: "PAGO PENDIENTE" },
  ANULADA: { tono: "neutro", texto: "ANULADA" },
};

// Cobro al completar la ruta; si la pasarela lo rechazó, el cliente reintenta desde la pasarela simulada.
function Pago({ factura, alPagar }: { factura: FacturaDTO; alPagar: () => void }) {
  const { id } = usePedido();
  const toast = useToast();
  const [abierta, setAbierta] = useState(false);
  const estado = ESTADOS_PAGO[factura.estado];
  const terminar = (f: FacturaDTO) => {
    setAbierta(false);
    toast(f.estado === "PAGADA" ? "Pago aprobado" : "El pago fue rechazado: la factura sigue pendiente");
    alPagar();
  };
  return (
    <section className={estilos.pago}>
      <Insignia tono={estado.tono} texto={estado.texto} />
      {factura.pago && <span className={estilos.tenue}>{`Último intento: ${factura.pago.metodo}`}</span>}
      {factura.estado === "PENDIENTE_PAGO" && <Boton onClick={() => setAbierta(true)}>Reintentar pago</Boton>}
      {abierta && <PasarelaPago pedidoId={id} factura={factura} alCerrar={() => setAbierta(false)} alTerminar={terminar} />}
    </section>
  );
}

// 09c: el recibo existe cuando la ruta cierra (antes el backend responde 409). Sin PDF: se imprime.
export function Recibo() {
  const { id } = usePedido();
  const { datos, error, recargar } = useDatos(() => nuloSi(409, obtenerFactura(id)).then((factura) => ({ factura })), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  if (!datos.factura) return <section className={comun.tarjeta}><p className={comun.ayuda}>El recibo se emite cuando la ruta cierra</p></section>;
  return (
    <div className={estilos.recibo}>
      <article className={estilos.papel}><Cabecera f={datos.factura} /><Desglose d={datos.factura.desglose} cancelado={datos.factura.pedido.estado === "CANCELADO"} /></article>
      <div className={estilos.lado}>
        <Pago factura={datos.factura} alPagar={recargar} />
        <Boton variante="secundario" className={estilos.imprimir} onClick={() => window.print()}>Imprimir</Boton>
      </div>
    </div>
  );
}
