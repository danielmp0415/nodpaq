import { nuloSi } from "../../api/cliente";
import { obtenerFactura } from "../../api/pedidos";
import type { FacturaDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Insignia } from "../../componentes/Insignia";
import { codigoPedido, codigoRuta, decimal1, diaLocal, fechaLarga, hora, km, moneda, porcentaje2 } from "../../lib/formato";
import { trayecto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { Fila, usePedido } from "./DetallePedido";
import comun from "./DetallePedido.module.css";
import estilos from "./Recibo.module.css";

function Cabecera({ f }: { f: FacturaDTO }) {
  const recogida = [fechaLarga(f.ruta.fechaRecogida), ...(f.pedido.horaRecogidaEstimada ? [hora(f.pedido.horaRecogidaEstimada)] : [])].join(" · ");
  return (
    <>
      <div className={estilos.titulo}><span>RECIBO-MANIFIESTO</span><strong>{f.numero}</strong></div>
      <p className={estilos.tenue}>COMPROBANTE DE PRUEBA · SIN VALOR FISCAL</p>
      <div className={estilos.bloque}>
        <Fila rotulo="CLIENTE">{f.empresa.nombre}</Fila>
        <Fila rotulo="RNC">{f.empresa.rnc}</Fila>
        <Fila rotulo="PEDIDO">{codigoPedido(f.pedido.id)}</Fila>
        <Fila rotulo="RUTA">{`${codigoRuta(f.ruta.id)} · ${f.ruta.placa}`}</Fila>
        <Fila rotulo="TRAYECTO">{trayecto(f.pedido)}</Fila>
        <Fila rotulo="RECOGIDA">{recogida}</Fila>
        <Fila rotulo="EMITIDO">{`${fechaLarga(diaLocal(f.emitidaEn))} · ${hora(f.emitidaEn)}`}</Fila>
      </div>
    </>
  );
}

function Desglose({ d }: { d: FacturaDTO["desglose"] }) {
  return (
    <>
      <div className={estilos.bloque}>
        <Fila rotulo="Distancia de tu pedido">{km(d.distanciaPedidoKm)}</Fila>
        <Fila rotulo="Costo total de la ruta">{moneda(d.costoRuta)}</Fila>
        <Fila rotulo="Tu ton-km">{decimal1(d.tonKm)}</Fila>
        <Fila rotulo="Participación">{porcentaje2(d.participacion)}</Fila>
      </div>
      <div className={estilos.bloque}>
        <Fila rotulo="Subtotal">{moneda(d.precio)}</Fila>
        <Fila rotulo="ITBIS">{moneda(d.itbis)}</Fila>
        <div className={estilos.total}><span>TOTAL</span><span>{moneda(d.total)}</span><Insignia tono="secundario" texto="FIJO" /></div>
        <Fila rotulo="Ahorro vs. envío individual" className={comun.ahorro}>{moneda(d.ahorro)}</Fila>
      </div>
      <p className={estilos.tenue}>Prototipo académico. No procesa pagos reales.</p>
    </>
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
      <article className={estilos.papel}><Cabecera f={datos.factura} /><Desglose d={datos.factura.desglose} /></article>
      <Boton variante="secundario" className={estilos.imprimir} onClick={() => window.print()}>Imprimir</Boton>
    </div>
  );
}
