import { useState } from "react";
import { useSearchParams } from "react-router";
import { listarLiquidaciones, pagarLiquidaciones, sumaNeto, type EstadoLiquidacion, type LiquidacionDTO, type ResultadoPago } from "../../api/liquidaciones";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import cabecera from "../../componentes/Encabezado.module.css";
import { Modal } from "../../componentes/Modal";
import { TablaLiquidaciones } from "../../componentes/TablaLiquidaciones";
import { useToast } from "../../componentes/Toast";
import { moneda } from "../../lib/formato";
import { contiene } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import { FiltroEstado } from "./FiltroEstado";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

// «Fallidas» son pendientes cuya última transferencia falló: se pueden reintentar desde ahí.
type Vista = EstadoLiquidacion | "FALLIDA";
const PESTANAS: { estado: Vista; texto: string }[] = [
  { estado: "PENDIENTE", texto: "Pendientes" },
  { estado: "FALLIDA", texto: "Fallidas" },
  { estado: "PAGADA", texto: "Pagadas" },
];

function resumenPago(r: ResultadoPago): string {
  const partes = [r.pagadas > 0 ? `Pagamos ${r.pagadas} liquidación(es) por ${moneda(r.total)}` : "No se pagó ninguna liquidación"];
  if (r.sinCuenta.length > 0) partes.push(`sin cuenta bancaria: ${r.sinCuenta.join(", ")}`);
  if (r.fallidas.length > 0) partes.push(`falló la transferencia: ${r.fallidas.join(", ")}`);
  return partes.join(" · ");
}

/** Lo que se va a pagar: se manda la lista que vio y confirmó el admin, no "todas" las que haya en ese momento. */
type Pago = LiquidacionDTO[];

function ModalPagar({ pago, cerrar }: { pago: Pago; cerrar: (pagado: boolean) => void }) {
  const toast = useToast();
  const transportistas = new Set(pago.map((l) => l.transportista.id)).size;
  const { error, cargando, enviar } = useEnvio(async () => {
    toast(resumenPago(await pagarLiquidaciones(pago.map((l) => l.id))));
    cerrar(true);
  });
  return (
    <Modal titulo="Confirmar pago" abierto alCerrar={() => cerrar(false)}>
      <form className={propios.formulario} onSubmit={enviar}>
        <p className={propios.nota}>{`Vas a transferir ${moneda(sumaNeto(pago))} a ${transportistas} transportista(s), una transferencia por cada uno, por ${pago.length} liquidación(es).`}</p>
        {error && <p role="alert" className={propios.error}>{error}</p>}
        <div className={propios.acciones}>
          <Boton type="button" variante="secundario" onClick={() => cerrar(false)}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Transferir</Boton>
        </div>
      </form>
    </Modal>
  );
}

type PropsPendientes = { lista: LiquidacionDTO[]; pagar: (p: Pago) => void };

// Las que no tienen cuenta bancaria no se pueden elegir; «Pagar todas» las deja pendientes y lo avisa.
function Pendientes({ lista, pagar }: PropsPendientes) {
  const [ids, setIds] = useState<number[]>([]);
  const alternar = (id: number) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const pagables = lista.filter((l) => l.transportista.tieneCuenta);
  const elegidas = pagables.filter((l) => ids.includes(l.id)); // las ya pagadas salen solas de la lista
  return (
    <div className={comun.tarjeta}>
      <div className={propios.acciones}>
        <Boton variante="secundario" disabled={elegidas.length === 0} onClick={() => pagar(elegidas)}>
          {`Pagar seleccionadas (${elegidas.length})`}
        </Boton>
        <Boton disabled={pagables.length === 0} onClick={() => pagar(pagables)}>{`Pagar todas · ${moneda(sumaNeto(pagables))}`}</Boton>
      </div>
      <TablaLiquidaciones lista={lista} conTransportista seleccion={{ ids, alternar }} />
    </div>
  );
}

// A8: liquidaciones de todos los transportistas; los lunes el sistema paga solo las pendientes.
// shortcut: trae todas y filtra aquí para contar cada pestaña; filtrar en el backend si pasan de unos miles.
export function Liquidaciones() {
  const [parametros] = useSearchParams();
  const [estado, setEstado] = useState<Vista>(parametros.get("vista") === "fallidas" ? "FALLIDA" : "PENDIENTE");
  const { datos, error, recargar } = useDatos(() => listarLiquidaciones(), []);
  const [busqueda, setBusqueda] = useState("");
  const enVista = (l: LiquidacionDTO, e: Vista) => (e === "FALLIDA" ? l.estado === "PENDIENTE" && l.fallo !== null : l.estado === e);
  const deEstado = (e: Vista) => (datos ?? []).filter((l) => enVista(l, e) && contiene([l.transportista.nombre, l.placa], busqueda));
  const [pago, setPago] = useState<Pago | null>(null);
  const cerrar = (pagado: boolean) => {
    setPago(null);
    if (pagado) recargar();
  };
  const contenido = estado !== "PAGADA"
    ? <Pendientes lista={deEstado(estado)} pagar={setPago} />
    : <div className={comun.tarjeta}><TablaLiquidaciones lista={deEstado("PAGADA")} conTransportista /></div>;
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Liquidaciones</h1><p>Lo que se le debe a cada transportista por sus rutas completadas, ya sin la comisión. Los lunes a las 8:00 se pagan solas.</p></div></header>
      <Campo etiqueta="Buscar transportista" placeholder="Nombre o placa" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <FiltroEstado rotulo="Estado de la liquidación" opciones={PESTANAS} actual={estado} cambiar={setEstado} cuenta={(e) => deEstado(e).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : contenido}
      {pago && <ModalPagar pago={pago} cerrar={cerrar} />}
    </div>
  );
}
