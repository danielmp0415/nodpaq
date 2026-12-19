import type { Para } from "../../api/indisponibilidad";
import { useNoDisponible } from "./ModalNoDisponible";
import { useState } from "react";
import { Link } from "react-router";
import { Info } from "lucide-react";
import { activarConductor, asignarConductor, listarConductores, reinvitarConductor, type Conductor } from "../../api/conductores";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import { Boton } from "../../componentes/Boton";
import { Confirmar } from "../../componentes/Confirmar";
import cabecera from "../../componentes/Encabezado.module.css";
import { Estrellas } from "../../componentes/Estrellas";
import { Insignia, estadoUsuario, type Tono } from "../../componentes/Insignia";
import { ListaCalificaciones } from "../../componentes/ListaCalificaciones";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { codigoRuta, diaLocal, fechaCorta } from "../../lib/formato";
import { useCambioConAviso } from "../../lib/useCambioConAviso";
import { useDatos } from "../../lib/useDatos";
import { mensajeDeError } from "../../api/cliente";
import { ErrorAlCargar } from "../Errores";
import tablas from "../empresa/Pedidos.module.css";
import estilos from "./Conductores.module.css";
import { Documento } from "./Documento";
import { ModalConductor } from "./ModalConductor";
import { ModalLicencia } from "./ModalLicencia";
import { Cargando } from "../../componentes/Cargando";

type Ruta = NonNullable<Conductor["rutaActual"]>;

const inactivo = (c: Conductor) => c.usuario?.activo === false; // sin usuario (alta antigua) cuenta como activo
const invitado = (c: Conductor) => c.usuario?.estado === "INVITADO"; // también inactivo: no recibe rutas hasta aceptar

function estado(c: Conductor): { tono: Tono; texto: string } {
  const r = c.rutaActual;
  if (inactivo(c)) return estadoUsuario(false, c.usuario?.estado);
  if (!r) return { tono: "exito", texto: "DISPONIBLE" };
  return r.estadoOperativo === "EN_CURSO" ? { tono: "secundario", texto: "EN RUTA" } : { tono: "primario", texto: "PROGRAMADO" };
}

function textoRuta(r: Ruta): string {
  const dia = diaLocal(r.fechaSalida);
  return `${codigoRuta(r.id)} · ${dia === diaLocal(new Date().toISOString()) ? "hoy" : fechaCorta(dia)}`;
}

type PropsLista = { rutas: RutaDTO[] | undefined; bloqueado: boolean; elegir: (r: RutaDTO) => void };

function ListaRutas({ rutas, bloqueado, elegir }: PropsLista) {
  if (rutas?.length === 0) return <p>No hay rutas por iniciar.</p>;
  return (
    <ul className={estilos.rutas}>
      {rutas?.map((r) => (
        <li key={r.id}>
          <button type="button" disabled={bloqueado} onClick={() => elegir(r)}>
            <strong>{`${codigoRuta(r.id)} · ${fechaCorta(r.fechaRecogida)}`}</strong>
            <span>{`${r.placa} · ${r.conductor ? `Conductor actual: ${r.conductor.nombre}` : "Sin conductor"}`}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

type PropsModal = { conductor: Conductor; alAsignar: () => void; alCerrar: () => void };

function ModalAsignar({ conductor, alAsignar, alCerrar }: PropsModal) {
  const { datos, error: errorCarga } = useDatos(listarRutas, []);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const libres = datos?.filter((r) => r.estadoOperativo === "EN_CONSOLIDACION" || r.estadoOperativo === "PROGRAMADA");
  const elegir = (r: RutaDTO) => {
    setError("");
    setEnviando(true);
    asignarConductor(r.id, conductor.id).then(alAsignar, (e: unknown) => {
      setError(mensajeDeError(e));
      setEnviando(false);
    });
  };
  return (
    <Modal titulo={`${conductor.rutaActual ? "Cambiar" : "Asignar"} ruta de ${conductor.nombre}`} abierto alCerrar={alCerrar}>
      {(error || errorCarga) && <p role="alert" className={estilos.error}>{error || errorCarga}</p>}
      <ListaRutas rutas={libres} bloqueado={enviando} elegir={elegir} />
      <div className={estilos.acciones}><Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton></div>
    </Modal>
  );
}

type PropsAccion = { c: Conductor; asignar: () => void; alternar: () => void };

function Accion({ c, asignar, alternar }: PropsAccion) {
  const activar = <button type="button" className={estilos.accion} onClick={alternar}>{invitado(c) ? "Reenviar invitación" : inactivo(c) ? "Activar" : "Desactivar"}</button>;
  if (inactivo(c)) return activar;
  return <>{c.usuario && !c.rutaActual && <>{activar}{" · "}</>}<AccionRuta c={c} asignar={asignar} /></>;
}

function AccionRuta({ c, asignar }: { c: Conductor; asignar: () => void }) {
  if (c.rutaActual?.estadoOperativo === "EN_CURSO") {
    return <Link className={tablas.enlace} to={`/transportista/rutas/${c.rutaActual.id}`}>Ver ruta</Link>;
  }
  return <button type="button" className={estilos.accion} onClick={asignar}>{c.rutaActual ? "Cambiar" : "Asignar ruta"}</button>;
}

function Promedio({ c }: { c: Conductor["calificacion"] }) {
  if (!c?.conductor) return <span className={tablas.tenue}>Sin calificar</span>;
  return <><Estrellas valor={c.conductor} /><span className={tablas.tenue}>{`${c.conductor.toFixed(1)} · ${c.total} ${c.total === 1 ? "calificación" : "calificaciones"}`}</span></>;
}

type Manejadores = { asignar: (c: Conductor) => void; alternar: (c: Conductor) => void; marcar: (c: Conductor) => void; licencia: (c: Conductor) => void };

function Fila({ c, fueraHoy, m }: { c: Conductor; fueraHoy: boolean; m: Manejadores }) {
  const e = estado(c);
  return (
    <tr>
      <td>
        <strong>{c.nombre}</strong>{c.usuario && <span className={tablas.tenue}>{c.usuario.email}</span>}
        {fueraHoy && <Insignia tono="neutro" texto="NO DISPONIBLE" />}
      </td>
      <td className={tablas.mono}>{c.cedula}</td>
      <td className={tablas.mono}>{c.licencia}<br /><Documento vence={c.vencimientoLicencia} estado={c.estadoLicencia} /></td>
      <td className={tablas.mono}>{c.rutaActual ? textoRuta(c.rutaActual) : "—"}</td>
      <td className={tablas.mono}>{c.rutaActual?.placa ?? "—"}</td>
      <td><Promedio c={c.calificacion} /></td>
      <td><Insignia {...e} /></td>
      <td className={tablas.derecha}>
        <Accion c={c} asignar={() => m.asignar(c)} alternar={() => m.alternar(c)} />{" · "}
        <button type="button" className={estilos.accion} aria-label={`Días no disponibles de ${c.nombre}`} onClick={() => m.marcar(c)}>Días no disponibles</button>{" · "}
        <button type="button" className={estilos.accion} aria-label={`Licencia de ${c.nombre}`} onClick={() => m.licencia(c)}>Licencia</button>
      </td>
    </tr>
  );
}

type PropsTabla = { conductores: Conductor[]; fueraHoy: (p: Para) => boolean; m: Manejadores };

function Tabla({ conductores, fueraHoy, m }: PropsTabla) {
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Conductor</th><th>Cédula</th><th>Licencia</th><th>Ruta actual</th><th>Camión</th><th>Calificación</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{conductores.map((c) => <Fila key={c.id} c={c} fueraHoy={fueraHoy({ conductorId: c.id })} m={m} />)}</tbody>
      </table>
    </div>
  );
}

const NOTA = (
  <p className={estilos.nota}>
    <Info size={16} strokeWidth={1.5} aria-hidden="true" />
    Cada conductor solo ve las rutas que le asignas: paradas, carga y contactos. No ve ganancias, ni la flota, ni las rutas de otros conductores.
  </p>
);

// Desactivar pide confirmación; activar no. Uno con rutas pendientes no se desactiva: el backend responde el motivo y se avisa.
function useAlternar(recargar: () => void) {
  const aplicar = useCambioConAviso(recargar);
  const [desactivando, setDesactivando] = useState<Conductor | null>(null);
  const cambiar = (c: Conductor) => aplicar(activarConductor(c.id, inactivo(c)), inactivo(c) ? `${c.nombre} puede volver a recibir rutas` : `${c.nombre} ya no puede entrar ni recibir rutas`);
  const alternar = (c: Conductor) => {
    if (invitado(c)) aplicar(reinvitarConductor(c.id), `Invitación reenviada a ${c.usuario?.email ?? c.nombre}`);
    else if (inactivo(c)) cambiar(c);
    else setDesactivando(c);
  };
  const confirmacion = desactivando && <Confirmar textos={{ titulo: "Desactivar conductor", texto: `${desactivando.nombre} no podrá entrar ni recibir rutas hasta que lo actives de nuevo.`, boton: "Desactivar" }} alConfirmar={() => cambiar(desactivando)} alCerrar={() => setDesactivando(null)} />;
  return { alternar, confirmacion };
}

function useLicencia(recargar: () => void) {
  const toast = useToast();
  const [conductor, abrir] = useState<Conductor | null>(null);
  const alGuardar = () => {
    abrir(null);
    toast("Licencia actualizada");
    recargar();
  };
  return { abrir, modal: conductor && <ModalLicencia conductor={conductor} alGuardar={alGuardar} alCerrar={() => abrir(null)} /> };
}

// RF-01.2: el conductor se asigna por ruta (PATCH /rutas/:id).
export function Conductores() {
  const { datos, error, recargar } = useDatos(listarConductores, []);
  const [elegido, setElegido] = useState<Conductor | null>(null);
  const [agregando, setAgregando] = useState(false);
  const noDisponible = useNoDisponible();
  const toast = useToast();
  const { alternar, confirmacion } = useAlternar(recargar);
  const licencia = useLicencia(recargar);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const listo = (mensaje: string) => () => {
    setElegido(null);
    setAgregando(false);
    toast(mensaje);
    recargar();
  };
  return (
    <div className={tablas.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Conductores</h1><p>Quién maneja cada ruta y cuál tiene asignada.</p></div>
        <Boton onClick={() => setAgregando(true)}>+ Agregar conductor</Boton>
      </header>
      <Tabla conductores={datos} fueraHoy={noDisponible.fueraHoy} m={{ asignar: setElegido, alternar, licencia: licencia.abrir, marcar: (c) => noDisponible.marcar({ conductorId: c.id, nombre: c.nombre }) }} />
      {NOTA}<ListaCalificaciones />
      {confirmacion}{noDisponible.modal}{licencia.modal}
      {elegido && <ModalAsignar conductor={elegido} alAsignar={listo("Conductor asignado")} alCerrar={() => setElegido(null)} />}
      {agregando && <ModalConductor alCrear={listo("Invitación enviada")} alCerrar={() => setAgregando(false)} />}
    </div>
  );
}
