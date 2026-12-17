import { useState } from "react";
import { Link } from "react-router";
import { listarFacturas, type FacturaListada } from "../../api/facturas";
import { Campo } from "../../componentes/Campo";
import { Cargando } from "../../componentes/Cargando";
import cabecera from "../../componentes/Encabezado.module.css";
import { codigoPedido, diaLocal, fechaCorta, moneda } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { FiltroEstado } from "../plataforma/FiltroEstado";
import propios from "../plataforma/Plataforma.module.css";
import comun from "./Pedidos.module.css";

type Pestana = "POR_PAGAR" | "PAGADA";
const PESTANAS: { estado: Pestana; texto: string }[] = [{ estado: "POR_PAGAR", texto: "Por pagar" }, { estado: "PAGADA", texto: "Pagadas" }];
const ESTADO: Record<FacturaListada["estado"], string> = { EMITIDA: "Se cobra al completar la ruta", PENDIENTE_PAGO: "Cobro rechazado", PAGADA: "Pagada" };

const dePestana = (f: FacturaListada, p: Pestana) => (p === "PAGADA") === (f.estado === "PAGADA");
// Fechas YYYY-MM-DD: se comparan como texto.
const enRango = (f: FacturaListada, desde: string, hasta: string) =>
  (!desde || diaLocal(f.emitidaEn) >= desde) && (!hasta || diaLocal(f.emitidaEn) <= hasta);

const Fila = ({ f }: { f: FacturaListada }) => (
  <tr>
    <td className={comun.mono}>{f.numero}</td>
    <td className={comun.mono}>{f.ncf ?? "—"}</td>
    <td className={comun.mono}><Link to={`/empresa/pedidos/${f.pedidoId}/recibo`} className={comun.enlace}>{codigoPedido(f.pedidoId)}</Link></td>
    <td>{f.sucursal ?? "—"}</td>
    <td className={comun.mono}>{fechaCorta(f.emitidaEn)}</td>
    <td>{ESTADO[f.estado]}</td>
    <td className={`${comun.mono} ${comun.derecha}`}><strong>{moneda(f.total)}</strong></td>
  </tr>
);

function Tabla({ lista }: { lista: FacturaListada[] }) {
  if (lista.length === 0) return <p className={propios.nota}>No hay facturas en este estado.</p>;
  return (
    <div className={comun.tarjeta}>
      <table className={comun.tabla} aria-label="Facturas">
        <thead><tr><th>Número</th><th>NCF</th><th>Pedido</th><th>Sucursal</th><th>Emitida</th><th>Estado</th><th className={comun.derecha}>Total</th></tr></thead>
        <tbody>{lista.map((f) => <Fila key={f.id} f={f} />)}</tbody>
      </table>
    </div>
  );
}

// RF-04.3: las facturas del cliente; cada una enlaza al recibo de su pedido (con el PDF).
export function Facturacion() {
  const { datos, error, recargar } = useDatos(listarFacturas, []);
  const [pestana, setPestana] = useState<Pestana>("POR_PAGAR");
  const [rango, setRango] = useState({ desde: "", hasta: "" });
  const lista = (p: Pestana) => (datos?.facturas ?? []).filter((f) => dePestana(f, p) && enRango(f, rango.desde, rango.hasta));
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Facturación</h1><p>Tus facturas: lo que falta por pagar y lo ya pagado.</p></div></header>
      {datos && (
        <div className={propios.fechas}>
          <p className={propios.aviso}>Pendiente de pago <strong>{moneda(datos.resumen.pendiente)}</strong></p>
          <p className={propios.aviso}>Pagado este mes <strong>{moneda(datos.resumen.pagadoMes)}</strong></p>
        </div>
      )}
      <div className={propios.fechas}>
        <Campo etiqueta="Desde" type="date" max={rango.hasta || undefined} value={rango.desde} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} />
        <Campo etiqueta="Hasta" type="date" min={rango.desde || undefined} value={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} />
      </div>
      <FiltroEstado rotulo="Estado de la factura" opciones={PESTANAS} actual={pestana} cambiar={setPestana} cuenta={(p) => lista(p).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : <Tabla lista={lista(pestana)} />}
    </div>
  );
}
