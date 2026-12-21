import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { listarCobros, type EstadoCobro, type FacturaPorCobrarDTO } from "../../api/admin";
import { Campo } from "../../componentes/Campo";
import { Paginacion } from "../../componentes/Paginacion";
import cabecera from "../../componentes/Encabezado.module.css";
import { codigoPedido, diaLocal, fechaCorta, moneda } from "../../lib/formato";
import { contiene } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { usePagina } from "../../lib/usePagina";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import { FiltroEstado } from "./FiltroEstado";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

const PESTANAS: { estado: EstadoCobro; texto: string }[] = [
  { estado: "PENDIENTE_PAGO", texto: "Rechazados" },
  { estado: "EMITIDA", texto: "Por cobrar al completar" },
  { estado: "PAGADA", texto: "Pagados" },
];

const NOTA: Record<EstadoCobro, string> = {
  PENDIENTE_PAGO: "La pasarela rechazó el cobro o la empresa no tiene tarjeta. El cliente puede reintentarlo desde su pedido.",
  EMITIDA: "La ruta cerró y se cobran solas cuando se completa.",
  PAGADA: "Cobros que la pasarela ya procesó.",
};

const Fila = ({ f }: { f: FacturaPorCobrarDTO }) => (
  <tr>
    <td><Link to={`/plataforma/empresas/${f.empresaId}`} className={comun.enlace}><strong>{f.empresa}</strong></Link></td>
    <td className={comun.mono}><Link to={`/plataforma/pedidos/${f.pedidoId}/recibo`} className={comun.enlace}>{codigoPedido(f.pedidoId)}</Link></td>
    <td className={comun.mono}>{fechaCorta(f.emitidaEn)}</td>
    <td className={comun.mono}>{f.ultimoIntento ? fechaCorta(f.ultimoIntento) : "—"}</td>
    <td className={`${comun.mono} ${comun.derecha}`}><strong>{moneda(f.total)}</strong></td>
  </tr>
);

// En Pagados cuenta el día del pago; en las demás, el de emisión. Fechas YYYY-MM-DD: se comparan como texto.
const fechaDe = (f: FacturaPorCobrarDTO) => diaLocal(f.estado === "PAGADA" && f.ultimoIntento ? f.ultimoIntento : f.emitidaEn);
const enRango = (f: FacturaPorCobrarDTO, desde: string, hasta: string) => (!desde || fechaDe(f) >= desde) && (!hasta || fechaDe(f) <= hasta);

const suma = (lista: FacturaPorCobrarDTO[]) => lista.reduce((s, f) => s + f.total, 0);

function Tabla({ lista, estado }: { lista: FacturaPorCobrarDTO[]; estado: EstadoCobro }) {
  const { visibles, paginacion } = usePagina(lista, 10);
  return (
    <div className={comun.tarjeta}>
      <p className={propios.nota}>{`${NOTA[estado]} En esta pestaña: ${moneda(suma(lista))}.`}</p>
      {lista.length === 0 ? <p className={propios.nota}>No hay facturas en este estado.</p> : (
        <table className={comun.tabla} aria-label="Facturas">
          <thead><tr><th>Empresa</th><th>Pedido</th><th>Emitida</th><th>{estado === "PAGADA" ? "Pagada" : "Último intento"}</th><th className={comun.derecha}>Total</th></tr></thead>
          <tbody>{visibles.map((f) => <Fila key={f.id} f={f} />)}</tbody>
        </table>
      )}
      <Paginacion {...paginacion} />
    </div>
  );
}

// Lo que los clientes deben a la plataforma y lo que ya pagaron, las facturas más viejas primero.
export function Cobros() {
  const [parametros] = useSearchParams();
  const [estado, setEstado] = useState<EstadoCobro>(parametros.get("vista") === "pagados" ? "PAGADA" : "PENDIENTE_PAGO");
  const { datos, error, recargar } = useDatos(listarCobros, []);
  const [busqueda, setBusqueda] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const pendientes = (datos ?? []).filter((f) => f.estado !== "PAGADA");
  const deEstado = (e: EstadoCobro) => (datos ?? []).filter((f) => f.estado === e && contiene([f.empresa, codigoPedido(f.pedidoId)], busqueda) && enRango(f, desde, hasta));
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Cobros</h1><p>Facturas de los clientes: pendientes y pagadas.</p></div></header>
      {datos && <p className={propios.aviso}>{`Total por cobrar a clientes: ${moneda(suma(pendientes))}, en ${pendientes.length} factura(s).`}</p>}
      <Campo etiqueta="Buscar empresa" placeholder="Empresa o PED-" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <div className={propios.fechas}>
        <Campo etiqueta="Desde" type="date" max={hasta || undefined} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <Campo etiqueta="Hasta" type="date" min={desde || undefined} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </div>
      <FiltroEstado rotulo="Estado del cobro" opciones={PESTANAS} actual={estado} cambiar={setEstado} cuenta={(e) => deEstado(e).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : <Tabla key={[estado, busqueda, desde, hasta].join("|")} lista={deEstado(estado)} estado={estado} />}
    </div>
  );
}
