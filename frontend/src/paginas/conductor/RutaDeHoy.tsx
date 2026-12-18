import { useEffect, useMemo, useRef, useState, type Ref } from "react";
import { Link } from "react-router";
import { confirmarRecogida, iniciarRuta } from "../../api/operacion";
import { type ParadaRutaDTO, type RutaDTO } from "../../api/rutas";
import { rutasConCopia } from "../../lib/rutasConCopia";
import { AvisoCopia } from "./AvisoCopia";
import { AvisoUbicacion } from "./AvisoUbicacion";
import { AVISO_ENCOLADA, enviarOEncolar, etiquetaParada } from "../../lib/confirmarOffline";
import { useSesion } from "../../sesion/sesion";
import { Boton } from "../../componentes/Boton";
import { estadoParada, estadoRuta, Insignia } from "../../componentes/Insignia";
import { MapaRuta } from "../../componentes/MapaRuta";
import { useToast } from "../../componentes/Toast";
import { bultos, codigoPedido, codigoRuta, diaLocal, fechaCorta, hora, km, kg, m3 } from "../../lib/formato";
import { urlRutaEnMaps } from "../../lib/mapaRuta";
import { entregaFallida, nombreTipo, paradaActual } from "../../lib/paradaActual";
import { rutaDelConductor } from "../../lib/rutaDelConductor";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import estilos from "./RutaDeHoy.module.css";
import { Cargando } from "../../componentes/Cargando";

export const hoy = () => diaLocal(new Date().toISOString());
export const tipoParada = (p: ParadaRutaDTO) => nombreTipo(p.tipo);
export const carga = (p: ParadaRutaDTO) => [kg(p.pesoKg), m3(p.volumenM3), ...(p.bultos ? [bultos(p.bultos)] : [])].join(" · ");

function Recoger({ r, p, alConfirmar }: { r: RutaDTO; p: ParadaRutaDTO; alConfirmar: () => void }) {
  const toast = useToast();
  const { usuario } = useSesion();
  const [hecha, setHecha] = useState(false); // sigue desactivado hasta que llegue la ruta recargada
  const { error, cargando, enviar } = useEnvio(async () => {
    const datos = { tipo: "RECOGIDA" as const, pedidoId: p.pedidoId, rutaId: r.id, etiqueta: etiquetaParada(p) };
    const resultado = await enviarOEncolar(usuario!.id, datos, () => confirmarRecogida(p.pedidoId));
    setHecha(true);
    toast(resultado === "encolada" ? AVISO_ENCOLADA : `Recogida de ${codigoPedido(p.pedidoId)} confirmada`);
    alConfirmar();
  });
  return (
    <form onSubmit={enviar} className={estilos.confirmar}>
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <Boton type="submit" cargando={cargando} disabled={hecha}>Confirmar recogida</Boton>
    </form>
  );
}

function Recogida({ r, p, alConfirmar }: { r: RutaDTO; p: ParadaRutaDTO; alConfirmar: () => void }) {
  if (r.estadoOperativo === "EN_CONSOLIDACION") return <p className={estilos.aviso}>La ruta aún no está cerrada; podrás confirmar cuando salga la hora de recogida.</p>;
  return <Recoger key={p.orden} r={r} p={p} alConfirmar={alConfirmar} />;
}

function Contacto({ p }: { p: ParadaRutaDTO }) {
  const { empresa, sucursal, nombre, telefono } = p.contacto;
  return (
    <p className={estilos.contacto}>
      {[nombre, empresa, sucursal].filter(Boolean).join(" · ")}
      {telefono && <a href={`tel:${telefono}`}>{telefono}</a>}
    </p>
  );
}

function Accion({ r, p, alConfirmar }: Omit<PropsTarjeta, "ref">) {
  const base = `/conductor/rutas/${r.id}/paradas/${p.pedidoId}`;
  if (p.tipo === "RECOGIDA") return <Recogida r={r} p={p} alConfirmar={alConfirmar} />;
  if (p.tipo === "DEVOLUCION") return <Link className={estilos.principal} to={`${base}/devolucion`}>Confirmar devolución</Link>;
  return (
    <>
      <Link className={estilos.principal} to={`${base}/entrega`}>Confirmar entrega</Link>
      <Link className={estilos.secundaria} to={`${base}/no-entrega`}>No se pudo entregar</Link>
    </>
  );
}

type PropsTarjeta = { r: RutaDTO; p: ParadaRutaDTO; alConfirmar: () => void; ref?: Ref<HTMLElement> };

function TarjetaActual({ r, p, alConfirmar, ref }: PropsTarjeta) {
  const n = r.paradas.indexOf(p) + 1;
  return (
    <section ref={ref} tabIndex={-1} aria-label="Parada actual" className={estilos.actual}>
      <header>
        <h2>{`Parada ${n} de ${r.paradas.length} · ${tipoParada(p)} en ${p.contacto.empresa}`}</h2>
        <Insignia tono="secundario" texto="AHORA" />
      </header>
      <p className={estilos.direccion}>{p.direccion}</p>
      <dl className={estilos.datos}>
        <div><dt>HORA ESTIMADA</dt><dd>{p.horaEstimada ? hora(p.horaEstimada) : "—"}</dd></div>
        <div><dt>CARGA</dt><dd>{carga(p)}</dd></div>
        <div><dt>PEDIDO</dt><dd>{codigoPedido(p.pedidoId)}</dd></div>
      </dl>
      <Contacto p={p} />
      <div className={estilos.acciones}>
        <a className={estilos.secundaria} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}>Cómo llegar</a>
        <Accion r={r} p={p} alConfirmar={alConfirmar} />
      </div>
    </section>
  );
}

/** RF-07.5: la ruta programada se inicia a mano (empieza a compartir la ubicación); sin señal, la primera recogida la inicia igual. */
function IniciarRuta({ r, alIniciar }: { r: RutaDTO; alIniciar: () => void }) {
  const toast = useToast();
  const { error, cargando, enviar } = useEnvio(async () => {
    await iniciarRuta(r.id);
    toast("Ruta iniciada: ve a la primera recogida");
    alIniciar();
  });
  return (
    <form onSubmit={enviar} className={estilos.iniciar}>
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <Boton type="submit" cargando={cargando}>Iniciar ruta</Boton>
    </form>
  );
}

function ListaParadas({ paradas, actual }: { paradas: ParadaRutaDTO[]; actual: number | null }) {
  return (
    <ol className={estilos.lista} aria-label="Paradas">
      {paradas.map((p, i) => {
        const e = estadoParada({ hecha: p.completadaEn !== null, porEnviar: p.porEnviar, fallida: entregaFallida(p, paradas) }, i === actual);
        return (
          <li key={p.orden}>
            <span className={estilos.numero}>{i + 1}</span>
            <div className={estilos.texto}><strong>{`${tipoParada(p)} · ${p.contacto.empresa}`}</strong><span>{p.direccion}</span></div>
            <Insignia {...e} />
            <span className={estilos.hora}>{p.horaEstimada ? hora(p.horaEstimada) : "—"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Encabezado({ r }: { r: RutaDTO }) {
  const salida = r.estadoOperativo === "EN_CURSO" ? "salió" : "salida";
  return (
    <header className={estilos.encabezado}>
      <div>
        <h1>{`Ruta ${codigoRuta(r.id)} · ${estadoRuta(r).texto.toLowerCase()}`}</h1>
        <p>{`${fechaCorta(r.fechaRecogida)} · ${salida} ${hora(r.horaSalida)} · ${r.placa} · ${r.paradas.length} paradas · ${km(r.distanciaTotalKm)}`}</p>
      </div>
      <Link className={estilos.secundaria} to={`/conductor/rutas/${r.id}/incidencia`}>Reportar incidencia</Link>
    </header>
  );
}

function Vista({ r, recargar }: { r: RutaDTO; recargar: () => void }) {
  const actual = paradaActual(r.paradas);
  const parada = actual === null ? null : r.paradas[actual];
  const rutaEnMaps = urlRutaEnMaps(r.paradas);
  const paradasMapa = useMemo(() => r.paradas.map((p) => ({ ...p, propia: true })), [r.paradas]); // estable: el mapa no se redibuja
  const tarjeta = useRef<HTMLElement>(null);
  const alIniciar = () => {
    tarjeta.current?.focus(); // la tarjeta ya es la primera recogida: el conductor queda en ella
    tarjeta.current?.scrollIntoView?.({ block: "start" });
    recargar();
  };
  return (
    <div className={estilos.pagina}>
      <Encabezado r={r} />
      {r.estadoOperativo === "PROGRAMADA" && <IniciarRuta r={r} alIniciar={alIniciar} />}
      <AvisoUbicacion rutaId={r.id} enCurso={r.estadoOperativo === "EN_CURSO"} />
      {parada ? <TarjetaActual ref={tarjeta} r={r} p={parada} alConfirmar={recargar} /> : <p className={estilos.aviso}>Todas las paradas de la ruta están hechas</p>}
      <div className={estilos.paradasYMapa}>
        <div className={estilos.tarjeta}><h2>Paradas</h2><p className={estilos.conteo}>{`${r.progreso.hechas} hechas · ${r.progreso.total - r.progreso.hechas} por hacer`}</p><ListaParadas paradas={r.paradas} actual={actual} /></div>
        <div className={estilos.mapaYEnlace}>
          {rutaEnMaps && <a className={estilos.secundaria} target="_blank" rel="noopener noreferrer" href={rutaEnMaps}>Abrir ruta completa en Maps</a>}
          <MapaRuta paradas={paradasMapa} />
        </div>
      </div>
    </div>
  );
}

// Ruta del día del conductor (RF-06): la parada actual arriba, con su acción.
export function RutaDeHoy() {
  const { datos, error, recargar } = useDatos(() => rutasConCopia(), []);
  useEffect(() => { // al enviarse la cola, la ruta guardada queda vieja
    window.addEventListener("cola-enviada", recargar);
    return () => window.removeEventListener("cola-enviada", recargar);
  }, [recargar]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const ruta = rutaDelConductor(datos.rutas, hoy());
  return <><AvisoCopia copiaDe={datos.copiaDe} />{ruta ? <Vista r={ruta} recargar={recargar} /> : (
    <div className={estilos.vacio}>
      <h1>No tienes rutas para hoy</h1>
      <span>Cuando tu transportista te asigne una ruta para hoy, aparece aquí con sus paradas.</span>
      <Link to="/conductor/rutas">Ver mis próximas rutas</Link>
    </div>
  )}</>;
}
