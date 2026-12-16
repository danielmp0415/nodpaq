import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { listarIncidencias, resolverIncidencia, type IncidenciaDTO } from "../../api/incidencias";
import { Boton } from "../../componentes/Boton";
import cabecera from "../../componentes/Encabezado.module.css";
import { Insignia } from "../../componentes/Insignia";
import { ESTADOS, hace, ListaIncidencias } from "../../componentes/ListaIncidencias";
import { Modal } from "../../componentes/Modal";
import { Paginacion } from "../../componentes/Paginacion";
import { ModalReasignar } from "../../componentes/ModalReasignar";
import { codigoIncidencia, codigoRuta, esteMes } from "../../lib/formato";
import { useToast } from "../../componentes/Toast";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

type Cambio = (i: IncidenciaDTO) => void;

function Resolver({ id, alCerrar, alResolver }: { id: number; alCerrar: () => void; alResolver: Cambio }) {
  const [nota, setNota] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => alResolver(await resolverIncidencia(id, nota.trim() || undefined)));
  return (
    <Modal titulo="Marcar resuelta" abierto alCerrar={alCerrar}>
      <form className={propios.formulario} onSubmit={enviar}>
        <label htmlFor="nota">Nota de resolución (opcional)</label>
        <textarea id="nota" value={nota} maxLength={255} rows={3} onChange={(e) => setNota(e.target.value)} />
        {error && <p role="alert" className={propios.error}>{error}</p>}
        <div className={propios.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Marcar resuelta</Boton>
        </div>
      </form>
    </Modal>
  );
}

const Dato = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => <div><dt>{rotulo}</dt><dd>{children}</dd></div>;

function Datos({ i }: { i: IncidenciaDTO }) {
  return (
    <dl className={propios.datos}>
      <Dato rotulo="Ruta">{i.rutaId === null ? "Sin ruta" : <><Link to={`/plataforma/rutas/${i.rutaId}`} className={comun.enlace}>{codigoRuta(i.rutaId)}</Link>{` · ${i.placa ?? "—"}`}</>}</Dato>
      <Dato rotulo="Transportista">{i.transportista ?? "—"}</Dato>
      <Dato rotulo="Paradas pendientes">{i.paradasPendientes}</Dato>
      <Dato rotulo="Clientes afectados">{`${i.clientesAfectados} · ya recibieron un correo`}</Dato>
      <Dato rotulo="Trasbordo">{i.requiereReasignacion ? "Pidió pasar la carga a otro camión" : "No lo pidió"}</Dato>
      {i.notaResolucion && <Dato rotulo="Resolución">{i.notaResolucion}</Dato>}
    </dl>
  );
}

type Dialogo = "reasignar" | "resolver" | null;

function Detalle({ i, cambiar }: { i: IncidenciaDTO; cambiar: Cambio }) {
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const avisar = useToast();
  const hecho = (mensaje: string): Cambio => (n) => { cambiar(n); setDialogo(null); avisar(mensaje); };
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`} aria-label="Detalle de la incidencia">
      <div className={propios.cabecera}>
        <div>
          <h2>{`${codigoIncidencia(i.id)} · ${i.tipo.nombre}`}</h2>
          <p className={propios.nota}>{`Reportada por ${i.conductor?.nombre ?? "—"} ${hace(i.creadaEn)}`}</p>
        </div>
        <Insignia {...ESTADOS[i.estado]} />
      </div>
      <Datos i={i} />
      <p className={propios.mensaje}>{i.detalle}</p>
      {i.estado !== "RESUELTA" && (
        <div className={propios.acciones}>
          {i.estado === "ABIERTA" && <Boton type="button" onClick={() => setDialogo("reasignar")}>Reasignar pedidos</Boton>}
          <Boton type="button" variante="secundario" onClick={() => setDialogo("resolver")}>Marcar resuelta</Boton>
        </div>
      )}
      {i.conductor && <p className={propios.pie}>{`Para responder, usa el correo del conductor: ${i.conductor.email}`}</p>}
      {dialogo === "reasignar" && <ModalReasignar incidenciaId={i.id} alCerrar={() => setDialogo(null)} alReasignar={hecho("Pedidos reasignados")} />}
      {dialogo === "resolver" && <Resolver id={i.id} alCerrar={() => setDialogo(null)} alResolver={hecho("Incidencia resuelta")} />}
    </section>
  );
}

const POR_PAGINA = 10;

type PropsLista = { todas: IncidenciaDTO[]; elegida: number | null; elegir: (id: number) => void };

function Lista({ todas, elegida, elegir }: PropsLista) {
  const [pagina, setPagina] = useState(1);
  const abiertas = todas.filter((i) => i.estado !== "RESUELTA").length;
  const resueltas = todas.filter((i) => i.estado === "RESUELTA" && esteMes(i.resueltaEn)).length;
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta} ${propios.principal}`}>
      <h2>Abiertas y recientes</h2>
      <p className={propios.nota}>{`${abiertas} abiertas · ${resueltas} resueltas este mes`}</p>
      <ListaIncidencias incidencias={todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)} seleccionada={elegida} alSeleccionar={elegir} />
      <Paginacion pagina={pagina} total={todas.length} porPagina={POR_PAGINA} ir={setPagina} />
    </section>
  );
}

function Vista({ lista }: { lista: IncidenciaDTO[] }) {
  const [cambios, setCambios] = useState<Record<number, IncidenciaDTO>>({});
  const [elegida, setElegida] = useState<number | null>(lista[0]?.id ?? null);
  const todas = lista.map((i) => cambios[i.id] ?? i);
  const actual = todas.find((i) => i.id === elegida);
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Incidencias</h1><p>Problemas que reportan los transportistas durante una ruta.</p></div></header>
      <div className={propios.columnas}>
        {lista.length === 0 ? <p>No hay incidencias.</p> : <>
        <Lista todas={todas} elegida={elegida} elegir={setElegida} />
        <div className={propios.lateral}>
          {actual ? <Detalle key={actual.id} i={actual} cambiar={(n) => setCambios((c) => ({ ...c, [n.id]: n }))} /> : <p className={propios.nota}>Elige una incidencia para ver su detalle.</p>}
        </div>
        </>}
      </div>
    </div>
  );
}

// A6: lista a la izquierda, detalle y acciones a la derecha.
export function Incidencias() {
  const { datos, error, recargar } = useDatos(() => listarIncidencias(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  return <Vista lista={datos} />;
}
