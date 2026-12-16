import { useState } from "react";
import { mensajeDeError } from "../api/cliente";
import { eliminarTarjeta, listarTarjetas, nombreTarjeta, predeterminarTarjeta, registrarTarjeta, type NuevaTarjeta } from "../api/tarjetas";
import type { TarjetaPago } from "../api/tipos";
import { Boton } from "../componentes/Boton";
import { Campo } from "../componentes/Campo";
import { Insignia } from "../componentes/Insignia";
import { Modal } from "../componentes/Modal";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { useDatos } from "../lib/useDatos";
import { useEnvio } from "../lib/useEnvio";
import { useValores } from "../lib/useValores";
import estilos from "./Perfil.module.css";

const VACIA = { titular: "", numero: "", vencimiento: "", cvv: "" };

// «MM/AA» del formulario a mes y año completos.
function aTarjeta(v: typeof VACIA): NuevaTarjeta {
  const m = /^(\d{1,2})\s*\/\s*(\d{2})$/.exec(v.vencimiento.trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) throw new Error("Escribe el vencimiento como MM/AA");
  return { titular: v.titular.trim(), numero: v.numero, mes: Number(m[1]), anio: 2000 + Number(m[2]), cvv: v.cvv.trim() };
}

function ModalTarjeta({ cerrar }: { cerrar: (agregada: boolean) => void }) {
  const toast = useToast();
  const { valores: v, enlazar } = useValores(VACIA);
  const { error, cargando, enviar } = useEnvio(async () => {
    await registrarTarjeta(aTarjeta(v));
    toast("Tarjeta agregada");
    cerrar(true);
  });
  return (
    <Modal titulo="Agregar tarjeta" abierto alCerrar={() => cerrar(false)}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <Campo etiqueta="Nombre en la tarjeta" autoComplete="cc-name" {...enlazar("titular")} />
        <Campo etiqueta="Número de tarjeta" inputMode="numeric" autoComplete="cc-number" {...enlazar("numero")} />
        <div className={estilos.rejilla}>
          <Campo etiqueta="Vencimiento (MM/AA)" inputMode="numeric" autoComplete="cc-exp" placeholder="08/29" {...enlazar("vencimiento")} />
          <Campo etiqueta="CVV" inputMode="numeric" autoComplete="cc-csc" maxLength={4} {...enlazar("cvv")} />
        </div>
        <p className={estilos.texto}>No guardamos el número completo ni el CVV: solo la marca y los últimos 4 dígitos.</p>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={() => cerrar(false)}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Agregar</Boton>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmarEliminar({ t, cerrar, eliminar }: { t: TarjetaPago; cerrar: () => void; eliminar: () => void }) {
  return (
    <Modal titulo="Eliminar tarjeta" abierto alCerrar={cerrar}>
      <div className={estilos.formulario}>
        <p>{`¿Eliminar ${nombreTarjeta(t)}?${t.predeterminada ? " Los cobros irán a la tarjeta más reciente que te quede." : ""}`}</p>
        <div className={estilos.acciones}>
          <Boton variante="secundario" onClick={cerrar}>Cancelar</Boton>
          <Boton onClick={() => { cerrar(); eliminar(); }}>Eliminar</Boton>
        </div>
      </div>
    </Modal>
  );
}

type PropsFila = { t: TarjetaPago; ocupado: boolean; actuar: (accion: () => Promise<TarjetaPago[]>, aviso: string) => void };

function FilaTarjeta({ t, ocupado, actuar }: PropsFila) {
  const [confirmando, setConfirmando] = useState(false);
  const vence = `Vence ${String(t.mes).padStart(2, "0")}/${String(t.anio).slice(-2)}`;
  return (
    <li className={estilos.tarjetaPago}>
      <div>
        <strong>{nombreTarjeta(t)}</strong>
        <span className={estilos.texto}>{`${t.titular} · ${vence}`}</span>
      </div>
      {t.predeterminada
        ? <Insignia tono="exito" texto="PREDETERMINADA" />
        : <Boton variante="secundario" disabled={ocupado} onClick={() => actuar(() => predeterminarTarjeta(t.id), "Tarjeta predeterminada cambiada")}>Hacer predeterminada</Boton>}
      <Boton variante="secundario" disabled={ocupado} aria-label={`Eliminar ${nombreTarjeta(t)}`} onClick={() => setConfirmando(true)}>Eliminar</Boton>
      {confirmando && <ConfirmarEliminar t={t} cerrar={() => setConfirmando(false)} eliminar={() => actuar(() => eliminarTarjeta(t.id), "Tarjeta eliminada")} />}
    </li>
  );
}

// Solo el admin de la empresa: los cobros van a la tarjeta predeterminada.
export function MetodosPago() {
  const toast = useToast();
  const { datos: cargadas, error, recargar } = useDatos(listarTarjetas, []);
  const [actualizadas, setActualizadas] = useState<TarjetaPago[] | null>(null); // la lista que devuelven predeterminar y eliminar
  const datos = actualizadas ?? cargadas;
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false); // una acción a la vez: evita doble clic
  const actuar = (accion: () => Promise<TarjetaPago[]>, aviso: string) => {
    setOcupado(true);
    accion().then((lista) => { setActualizadas(lista); toast(aviso); }, (e: unknown) => toast(mensajeDeError(e), "error")).finally(() => setOcupado(false));
  };
  const cerrar = (agregada: boolean) => {
    setAbierto(false);
    if (!agregada) return;
    setActualizadas(null);
    recargar();
  };
  return (
    <Tarjeta className={`${estilos.seccion} ${estilos.formulario}`}>
      <h2>Métodos de pago</h2>
      <p className={estilos.texto}>Al completar cada ruta cobramos los pedidos a la tarjeta predeterminada.</p>
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      {datos?.length === 0 && <p role="status" className={estilos.error}>No tienes tarjetas: agrega una para que tus pedidos se puedan cobrar.</p>}
      {datos && datos.length > 0 && <ul className={estilos.lista}>{datos.map((t) => <FilaTarjeta key={t.id} t={t} ocupado={ocupado} actuar={actuar} />)}</ul>}
      <div className={estilos.acciones}><Boton onClick={() => setAbierto(true)}>Agregar tarjeta</Boton></div>
      {abierto && <ModalTarjeta cerrar={cerrar} />}
    </Tarjeta>
  );
}
