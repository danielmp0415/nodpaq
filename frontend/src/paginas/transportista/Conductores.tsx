import { useState } from "react";
import { Link } from "react-router";
import { Info } from "lucide-react";
import { activarConductor, asignarConductor, listarConductores, type Conductor } from "../../api/conductores";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import { Boton } from "../../componentes/Boton";
import cabecera from "../../componentes/Encabezado.module.css";
import { Estrellas } from "../../componentes/Estrellas";
import { Insignia, type Tono } from "../../componentes/Insignia";
import { ListaCalificaciones } from "../../componentes/ListaCalificaciones";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { codigoRuta, diaLocal, fechaCorta } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { mensajeDeError } from "../../api/cliente";
import { ErrorAlCargar } from "../Errores";
import tablas from "../empresa/Pedidos.module.css";
import estilos from "./Conductores.module.css";
import { ModalConductor } from "./ModalConductor";

type Ruta = NonNullable<Conductor["rutaActual"]>;

function estado({ rutaActual: r, usuario }: Conductor): { tono: Tono; texto: string } {
  if (usuario?.activo === false) return { tono: "neutro", texto: "INACTIVO" };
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
  const activar = <button type="button" className={estilos.accion} onClick={alternar}>{c.usuario?.activo ? "Desactivar" : "Activar"}</button>;
  if (c.usuario?.activo === false) return activar;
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

function Fila({ c, asignar, alternar }: PropsAccion) {
  const e = estado(c);
  return (
    <tr>
      <td><strong>{c.nombre}</strong>{c.usuario && <span className={tablas.tenue}>{c.usuario.email}</span>}</td>
      <td className={tablas.mono}>{c.cedula}</td>
      <td className={tablas.mono}>{c.licencia}</td>
      <td className={tablas.mono}>{c.rutaActual ? textoRuta(c.rutaActual) : "—"}</td>
      <td className={tablas.mono}>{c.rutaActual?.placa ?? "—"}</td>
      <td><Promedio c={c.calificacion} /></td>
      <td><Insignia {...e} /></td>
      <td className={tablas.derecha}><Accion c={c} asignar={asignar} alternar={alternar} /></td>
    </tr>
  );
}

type PropsTabla = { conductores: Conductor[]; asignar: (c: Conductor) => void; alternar: (c: Conductor) => void };

function Tabla({ conductores, asignar, alternar }: PropsTabla) {
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Conductor</th><th>Cédula</th><th>Licencia</th><th>Ruta actual</th><th>Camión</th><th>Calificación</th><th>Estado</th><th><span hidden>Acciones</span></th></tr></thead>
        <tbody>{conductores.map((c) => <Fila key={c.id} c={c} asignar={() => asignar(c)} alternar={() => alternar(c)} />)}</tbody>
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

// Solo conductores con usuario se activan o desactivan; uno con rutas pendientes no se desactiva (lo dice el backend).
function useAlternar(recargar: () => void) {
  const toast = useToast();
  return (c: Conductor) => {
    const activo = !c.usuario?.activo;
    activarConductor(c.id, activo).then(() => {
      toast(activo ? `${c.nombre} puede volver a recibir rutas` : `${c.nombre} ya no puede entrar ni recibir rutas`);
      recargar();
    }, (e: unknown) => toast(mensajeDeError(e)));
  };
}

// RF-01.2: el conductor se asigna por ruta (PATCH /rutas/:id).
export function Conductores() {
  const { datos, error, recargar } = useDatos(listarConductores, []);
  const [elegido, setElegido] = useState<Conductor | null>(null);
  const [agregando, setAgregando] = useState(false);
  const toast = useToast();
  const alternar = useAlternar(recargar);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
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
      <Tabla conductores={datos} asignar={setElegido} alternar={alternar} />
      {NOTA}
      <ListaCalificaciones />
      {elegido && <ModalAsignar conductor={elegido} alAsignar={listo("Conductor asignado")} alCerrar={() => setElegido(null)} />}
      {agregando && <ModalConductor alCrear={listo("Invitación enviada")} alCerrar={() => setAgregando(false)} />}
    </div>
  );
}
