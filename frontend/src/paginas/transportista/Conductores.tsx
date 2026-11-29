import { useState } from "react";
import { Link } from "react-router";
import { Info } from "lucide-react";
import { asignarConductor, listarConductores, type Conductor } from "../../api/conductores";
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

type Ruta = NonNullable<Conductor["rutaActual"]>;

function estado(r: Ruta | null): { tono: Tono; texto: string } {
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

function Accion({ c, asignar }: { c: Conductor; asignar: () => void }) {
  if (c.rutaActual?.estadoOperativo === "EN_CURSO") {
    return <Link className={tablas.enlace} to={`/transportista/rutas/${c.rutaActual.id}`}>Ver ruta</Link>;
  }
  return <button type="button" className={estilos.accion} onClick={asignar}>{c.rutaActual ? "Cambiar" : "Asignar ruta"}</button>;
}

function Promedio({ c }: { c: Conductor["calificacion"] }) {
  if (!c?.conductor) return <span className={tablas.tenue}>Sin calificar</span>;
  return <><Estrellas valor={c.conductor} /><span className={tablas.tenue}>{`${c.conductor.toFixed(1)} · ${c.total} ${c.total === 1 ? "calificación" : "calificaciones"}`}</span></>;
}

function Fila({ c, asignar }: { c: Conductor; asignar: () => void }) {
  const e = estado(c.rutaActual);
  return (
    <tr>
      <td><strong>{c.nombre}</strong>{c.usuario && <span className={tablas.tenue}>{c.usuario.email}</span>}</td>
      <td className={tablas.mono}>{c.cedula}</td>
      <td className={tablas.mono}>{c.licencia}</td>
      <td className={tablas.mono}>{c.rutaActual ? textoRuta(c.rutaActual) : "—"}</td>
      <td className={tablas.mono}>{c.rutaActual?.placa ?? "—"}</td>
      <td><Promedio c={c.calificacion} /></td>
      <td><Insignia {...e} /></td>
      <td className={tablas.derecha}><Accion c={c} asignar={asignar} /></td>
    </tr>
  );
}

function Tabla({ conductores, asignar }: { conductores: Conductor[]; asignar: (c: Conductor) => void }) {
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Conductor</th><th>Cédula</th><th>Licencia</th><th>Ruta actual</th><th>Camión</th><th>Calificación</th><th>Estado</th><th><span hidden>Acciones</span></th></tr></thead>
        <tbody>{conductores.map((c) => <Fila key={c.id} c={c} asignar={() => asignar(c)} />)}</tbody>
      </table>
    </div>
  );
}

// RF-01.2: el conductor se asigna por ruta (PATCH /rutas/:id).
export function Conductores() {
  const { datos, error, recargar } = useDatos(listarConductores, []);
  const [elegido, setElegido] = useState<Conductor | null>(null);
  const toast = useToast();
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const asignado = () => {
    setElegido(null);
    toast("Conductor asignado");
    recargar();
  };
  return (
    <div className={tablas.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Conductores</h1><p>Quién maneja cada ruta y cuál tiene asignada.</p></div>
        <p className={estilos.alta}>Para dar de alta un conductor, pide su acceso al equipo de la plataforma.</p>
      </header>
      <Tabla conductores={datos} asignar={setElegido} />
      <p className={estilos.nota}>
        <Info size={16} strokeWidth={1.5} aria-hidden="true" />
        Cada conductor solo ve las rutas que le asignas: paradas, carga y contactos. No ve ganancias, ni la flota, ni las rutas de otros conductores.
      </p>
      <ListaCalificaciones />
      {elegido && <ModalAsignar conductor={elegido} alAsignar={asignado} alCerrar={() => setElegido(null)} />}
    </div>
  );
}
