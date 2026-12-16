import { Link } from "react-router";
import type { LiquidacionDTO } from "../api/liquidaciones";
import { codigoRuta, fechaCorta, moneda } from "../lib/formato";
import comun from "../paginas/empresa/Pedidos.module.css";
import { Insignia } from "./Insignia";
import estilos from "./TablaLiquidaciones.module.css";

/** `conTransportista` es la vista de plataforma: el transportista y la ruta enlazan a su detalle. Con `seleccion` (plataforma, pendientes) cada fila con cuenta bancaria se puede marcar para pagar. */
export type Seleccion = { ids: number[]; alternar: (id: number) => void };
type Props = { lista: LiquidacionDTO[]; conTransportista?: boolean; seleccion?: Seleccion };

function Estado({ l }: { l: LiquidacionDTO }) {
  if (l.estado === "PAGADA") return <Insignia tono="exito" texto={`PAGADA ${l.fecha ? fechaCorta(l.fecha) : ""}`.trim()} />;
  if (!l.transportista.tieneCuenta) return <Insignia tono="peligro" texto="SIN CUENTA BANCARIA" />;
  if (l.fallo) return <><Insignia tono="peligro" texto="TRANSFERENCIA FALLIDA" /><p className={estilos.nota}>{`${fechaCorta(l.fallo.fecha)}: ${l.fallo.motivo}`}</p></>;
  return <Insignia tono="neutro" texto="PENDIENTE" />;
}

function Marca({ l, seleccion }: { l: LiquidacionDTO; seleccion: Seleccion }) {
  const nombre = `Pagar ${codigoRuta(l.rutaId)} de ${l.transportista.nombre}`;
  return <input type="checkbox" aria-label={nombre} disabled={!l.transportista.tieneCuenta} checked={seleccion.ids.includes(l.id)} onChange={() => seleccion.alternar(l.id)} />;
}

const Fila = ({ l, conTransportista, seleccion }: { l: LiquidacionDTO; conTransportista: boolean; seleccion?: Seleccion }) => (
  <tr>
    {seleccion && <td><Marca l={l} seleccion={seleccion} /></td>}
    {conTransportista && <td><Link to={`/plataforma/aprobaciones/${l.transportista.id}`} className={comun.enlace}><strong>{l.transportista.nombre}</strong></Link></td>}
    <td className={comun.mono}>
      {conTransportista ? <Link to={`/plataforma/rutas/${l.rutaId}`} className={comun.enlace}>{codigoRuta(l.rutaId)}</Link> : codigoRuta(l.rutaId)}
      {` · ${l.placa}`}
    </td>
    <td className={comun.mono}>{fechaCorta(l.fechaRuta)}</td>
    <td className={`${comun.mono} ${comun.derecha}`}>{moneda(l.bruto)}</td>
    <td className={`${comun.mono} ${comun.derecha}`}>{moneda(l.comision)}</td>
    <td className={`${comun.mono} ${comun.derecha}`}><strong>{moneda(l.neto)}</strong></td>
    <td><Estado l={l} /></td>
  </tr>
);

export function TablaLiquidaciones({ lista, conTransportista = false, seleccion }: Props) {
  if (lista.length === 0) return <p className={estilos.nota}>No hay liquidaciones.</p>;
  return (
    <div className={estilos.desplazable}>
      <table className={comun.tabla} aria-label="Liquidaciones" tabIndex={0}>
        <thead><tr>
          {seleccion && <th><span className="solo-lector">Elegir</span></th>}
          {conTransportista && <th>Transportista</th>}
          <th>Ruta</th><th>Fecha</th><th className={comun.derecha}>Bruto</th><th className={comun.derecha}>Comisión</th><th className={comun.derecha}>Neto</th><th>Estado</th>
        </tr></thead>
        <tbody>{lista.map((l) => <Fila key={l.id} l={l} conTransportista={conTransportista} seleccion={seleccion} />)}</tbody>
      </table>
    </div>
  );
}
