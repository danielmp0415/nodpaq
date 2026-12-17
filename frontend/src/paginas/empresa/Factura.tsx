import type { FacturaDTO } from "../../api/tipos";
import logo from "../../assets/logo.svg";
import { codigoPedido, codigoRuta, decimal1, fechaLarga, hora, kg, km, m3, moneda, porcentaje2 } from "../../lib/formato";
import { trayecto } from "../../lib/texto";
import { LogoEmpresa } from "../../componentes/LogoEmpresa";
import estilos from "./Factura.module.css";

// Documento de la factura (09c), con la forma de una factura comercial: emisor, cliente, líneas y totales.
// Es lo único que sale al imprimir; el estado del pago y los botones quedan fuera.
// El PDF que llega por correo al entregar repite este diseño (backend/src/core/pedidos/factura.pdf.ts): cambiar los dos.

const Dato = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
  <div className={estilos.dato}><dt>{rotulo}</dt><dd>{valor}</dd></div>
);

function Encabezado({ f }: { f: FacturaDTO }) {
  return (
    <header className={estilos.encabezado}>
      <div className={estilos.emisor}>
        <img src={logo} alt="" width={40} height={40} />
        <div>
          <strong>FullRoad</strong>
          <span>Plataforma digital de optimización logística y carga compartida</span>
          <span>Santo Domingo, República Dominicana</span>
        </div>
      </div>
      <div className={estilos.documento}>
        <p className={estilos.tipo}>FACTURA</p>
        <p className={estilos.numero}>{f.numero}</p>
        <p className={estilos.tenue}>Comprobante de prueba · sin valor fiscal</p>
      </div>
    </header>
  );
}

function Partes({ f }: { f: FacturaDTO }) {
  const p = f.pedido;
  return (
    <section className={estilos.partes}>
      <div className={estilos.cliente}>
        <p className={estilos.rotulo}>FACTURAR A</p>
        <LogoEmpresa nombre={f.empresa.nombre} className={estilos.logoCliente} />
        <strong>{f.empresa.nombre}</strong>
        <span>{`RNC ${f.empresa.rnc}`}</span>
        {f.ncf && <span>{`NCF ${f.ncf}`}</span>}
        {p.sucursal && <span>{`Sucursal ${p.sucursal.nombre}`}</span>}
        <span>{`Solicitado por ${p.creadoPor.nombre}`}</span>
      </div>
      <dl className={estilos.datos}>
        <Dato rotulo="Fecha" valor={`${fechaLarga(f.emitidaEn)} · ${hora(f.emitidaEn)}`} />
        <Dato rotulo="Pedido" valor={codigoPedido(p.id)} />
        <Dato rotulo="Ruta" valor={f.ruta ? `${codigoRuta(f.ruta.id)} · ${f.ruta.placa}` : "—"} />
        <Dato rotulo="Término" valor={f.tarjeta ? `Tarjeta ${f.tarjeta.marca} •••• ${f.tarjeta.ultimos4}` : "Tarjeta de la empresa"} />
      </dl>
    </section>
  );
}

// Una sola línea: el servicio se cobra por ton-km (o el cargo fijo si el pedido se canceló).
function Lineas({ f, cancelado }: { f: FacturaDTO; cancelado: boolean }) {
  const p = f.pedido;
  const d = f.desglose;
  const recogida = fechaLarga(f.ruta?.fechaRecogida ?? p.fechaRecogida);
  const [cantidad, unidad, precio] = cancelado ? ["1", "Servicio", d.precio] : [decimal1(d.tonKm), "ton-km", d.tonKm > 0 ? d.precio / d.tonKm : d.precio];
  return (
    <table className={estilos.lineas} aria-label="Detalle de la factura" tabIndex={0}>
      <thead><tr><th>Descripción</th><th>Cant.</th><th>Unidad</th><th>Precio</th><th>ITBIS</th><th>Neto</th></tr></thead>
      <tbody>
        <tr>
          <td>
            <strong>{cancelado ? `Cargo por cancelación · ${codigoPedido(p.id)}` : `Transporte compartido · ${codigoPedido(p.id)}`}</strong>
            <span>{`${trayecto(p)} · recogida ${recogida}`}</span>
            <span>{`${kg(p.pesoKg)} · ${m3(p.volumenM3)} · ${p.bultos} bultos`}</span>
          </td>
          <td>{cantidad}</td><td>{unidad}</td><td>{moneda(precio)}</td><td>{moneda(d.itbis)}</td><td>{moneda(d.precio)}</td>
        </tr>
      </tbody>
    </table>
  );
}

const Reparto = ({ d }: { d: FacturaDTO["desglose"] }) => (
  <div className={estilos.reparto}>
    <p className={estilos.rotulo}>CÓMO SE CALCULÓ</p>
    <dl className={estilos.datos}>
      <Dato rotulo="Distancia de tu pedido" valor={km(d.distanciaPedidoKm)} />
      <Dato rotulo="Costo total de la ruta" valor={moneda(d.costoRuta)} />
      <Dato rotulo="Tu ton-km" valor={decimal1(d.tonKm)} />
      <Dato rotulo="Participación" valor={porcentaje2(d.participacion)} />
    </dl>
    <p className={estilos.ahorro}>{`Ahorro vs. envío individual: ${moneda(d.ahorro)}`}</p>
  </div>
);

const Totales = ({ d, cancelado }: { d: FacturaDTO["desglose"]; cancelado: boolean }) => (
  <dl className={estilos.totales}>
    <Dato rotulo={cancelado ? "Cargo por cancelación" : "Subtotal"} valor={moneda(d.precio)} />
    <Dato rotulo="ITBIS" valor={moneda(d.itbis)} />
    <div className={estilos.total}><dt>TOTAL</dt><dd>{moneda(d.total)}</dd></div>
  </dl>
);

export function DocumentoFactura({ f }: { f: FacturaDTO }) {
  const cancelado = f.pedido.estado === "CANCELADO";
  return (
    <article className={estilos.papel} aria-label={`Factura ${f.numero}`}>
      <Encabezado f={f} />
      <Partes f={f} />
      <Lineas f={f} cancelado={cancelado} />
      <section className={estilos.cierre}>
        {cancelado ? <span /> : <Reparto d={f.desglose} />}
        <Totales d={f.desglose} cancelado={cancelado} />
      </section>
      <footer className={estilos.pie}>Prototipo académico. No procesa pagos reales.</footer>
    </article>
  );
}
