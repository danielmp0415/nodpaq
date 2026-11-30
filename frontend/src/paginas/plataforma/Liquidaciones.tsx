import { useState } from "react";
import { listarLiquidaciones, pagarLiquidaciones, sumaNeto, type EstadoLiquidacion, type LiquidacionDTO, type ResultadoPago } from "../../api/liquidaciones";
import { Boton } from "../../componentes/Boton";
import cabecera from "../../componentes/Encabezado.module.css";
import { Modal } from "../../componentes/Modal";
import { TablaLiquidaciones } from "../../componentes/TablaLiquidaciones";
import { useToast } from "../../componentes/Toast";
import { moneda } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";

const PESTANAS: { estado: EstadoLiquidacion; texto: string }[] = [
  { estado: "PENDIENTE", texto: "Pendientes" },
  { estado: "PAGADA", texto: "Pagadas" },
];

function resumenPago(r: ResultadoPago): string {
  const partes = [r.pagadas > 0 ? `Pagamos ${r.pagadas} liquidación(es) por ${moneda(r.total)}` : "No se pagó ninguna liquidación"];
  if (r.sinCuenta.length > 0) partes.push(`sin cuenta bancaria: ${r.sinCuenta.join(", ")}`);
  if (r.fallidas.length > 0) partes.push(`falló la transferencia: ${r.fallidas.join(", ")}`);
  return partes.join(" · ");
}

/** Lo que se va a pagar: sin `ids`, todas las pendientes. */
type Pago = { ids?: number[]; lista: LiquidacionDTO[] };

function ModalPagar({ pago, cerrar }: { pago: Pago; cerrar: (pagado: boolean) => void }) {
  const toast = useToast();
  const transportistas = new Set(pago.lista.map((l) => l.transportista.id)).size;
  const { error, cargando, enviar } = useEnvio(async () => {
    toast(resumenPago(await pagarLiquidaciones(pago.ids)));
    cerrar(true);
  });
  return (
    <Modal titulo="Confirmar pago" abierto alCerrar={() => cerrar(false)}>
      <form className={propios.formulario} onSubmit={enviar}>
        <p className={propios.nota}>{`Vas a transferir ${moneda(sumaNeto(pago.lista))} a ${transportistas} transportista(s), una transferencia por cada uno, por ${pago.lista.length} liquidación(es).`}</p>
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
  const [ids, setIds] = useState<Set<number>>(new Set());
  const alternar = (id: number) => setIds((s) => {
    const n = new Set(s);
    if (!n.delete(id)) n.add(id);
    return n;
  });
  const pagables = lista.filter((l) => l.transportista.tieneCuenta);
  const elegidas = pagables.filter((l) => ids.has(l.id));
  return (
    <div className={comun.tarjeta}>
      <div className={propios.acciones}>
        <Boton variante="secundario" disabled={elegidas.length === 0} onClick={() => pagar({ ids: elegidas.map((l) => l.id), lista: elegidas })}>
          {`Pagar seleccionadas (${elegidas.length})`}
        </Boton>
        <Boton disabled={pagables.length === 0} onClick={() => pagar({ lista: pagables })}>{`Pagar todas · ${moneda(sumaNeto(pagables))}`}</Boton>
      </div>
      <TablaLiquidaciones lista={lista} conTransportista seleccion={{ ids, alternar }} />
    </div>
  );
}

function Pestanas({ estado, cambiar }: { estado: EstadoLiquidacion; cambiar: (e: EstadoLiquidacion) => void }) {
  return (
    <div role="group" aria-label="Estado de la liquidación" className={propios.pestanas}>
      {PESTANAS.map((p) => <button key={p.estado} type="button" aria-pressed={p.estado === estado} onClick={() => cambiar(p.estado)}>{p.texto}</button>)}
    </div>
  );
}

// A8: liquidaciones de todos los transportistas; los lunes el sistema paga solo las pendientes.
export function Liquidaciones() {
  const [estado, setEstado] = useState<EstadoLiquidacion>("PENDIENTE");
  const { datos, error, recargar } = useDatos(() => listarLiquidaciones(estado), [estado]);
  const [pago, setPago] = useState<Pago | null>(null);
  const cerrar = (pagado: boolean) => {
    setPago(null);
    if (pagado) recargar();
  };
  const contenido = estado === "PENDIENTE"
    ? <Pendientes key={JSON.stringify(datos?.map((l) => l.id))} lista={datos ?? []} pagar={setPago} />
    : <div className={comun.tarjeta}><TablaLiquidaciones lista={datos ?? []} conTransportista /></div>;
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Liquidaciones</h1><p>Lo que se le debe a cada transportista por sus rutas completadas, ya sin la comisión. Los lunes a las 8:00 se pagan solas.</p></div></header>
      <Pestanas estado={estado} cambiar={setEstado} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <p>Cargando…</p> : contenido}
      {pago && <ModalPagar pago={pago} cerrar={cerrar} />}
    </div>
  );
}
