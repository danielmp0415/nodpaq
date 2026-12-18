import { useCallback, useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import type { ParadaRutaDTO, RutaDTO } from "../../api/rutas";
import { posicionDeRuta } from "../../api/seguimiento";
import { CamionCarga } from "../../componentes/CamionCarga";
import { estadoParada, estadoRuta, Insignia } from "../../componentes/Insignia";
import cabecera from "../../componentes/Encabezado.module.css";
import { MapaRuta } from "../../componentes/MapaRuta";
import { codigoPedido, codigoRuta, fechaLarga, hora, km, kg, m3, moneda, porcentaje } from "../../lib/formato";
import { entregaFallida, nombreTipo, paradaActual } from "../../lib/paradaActual";
import { ordenCarga } from "../../lib/ordenCarga";
import { useBases } from "../../lib/bases";
import { cargarRutas } from "../../lib/rutasConIncidencia";
import { textoUbicacion } from "../../lib/ubicacionCamion";
import { useDatos } from "../../lib/useDatos";
import { usePosicionCamion } from "../../lib/usePosicionCamion";
import { useSesion } from "../../sesion/sesion";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "./Rutas.module.css";
import { RechazarRuta } from "./RechazarRuta";
import { Cargando } from "../../componentes/Cargando";

const Dato = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div><dt>{rotulo}</dt><dd>{children}</dd></div>
);

function Costo({ r }: { r: RutaDTO }) {
  if (r.costoTotal === undefined || r.costoPorKm === undefined) return null;
  return (
    <Dato rotulo="COSTO DE LA RUTA">
      <span>{`${km(r.distanciaTotalKm)} × ${moneda(r.costoPorKm)}`}</span>
      <strong>{moneda(r.costoTotal)}</strong>
    </Dato>
  );
}

function Ganancia({ r }: { r: RutaDTO }) {
  if (r.netoEstimado === undefined || r.netoEstimado === null) return null;
  return (
    <Dato rotulo="GANANCIA ESTIMADA">
      <strong>{moneda(r.netoEstimado)}</strong>
      {r.estadoOperativo === "EN_CONSOLIDACION" && <span>Puede cambiar hasta que la ruta cierre</span>}
    </Dato>
  );
}

/** Hora real y, en las entregas, quién recibió. */
function Hecha({ p }: { p: ParadaRutaDTO }) {
  if (!p.completadaEn) return null;
  return <span className={comun.tenue}>{`${hora(p.completadaEn)}${p.recibidoPor ? ` · recibió ${p.recibidoPor}` : ""}`}</span>;
}

type PropsFila = { p: ParadaRutaDTO; conEstado: boolean; ahora: boolean; fallida: boolean };

/** La plataforma navega a la empresa y al pedido; los demás roles solo los ven. */
function PedidoYEmpresa({ p }: { p: ParadaRutaDTO }) {
  const { plataforma } = useBases();
  const empresa = <strong>{p.contacto.empresa}</strong>;
  if (!plataforma) return <><td className={comun.mono}>{codigoPedido(p.pedidoId)}</td><td>{empresa}<span className={comun.tenue}>{p.direccion}</span></td></>;
  return (
    <>
      <td className={comun.mono}><Link to={`/plataforma/pedidos/${p.pedidoId}`} className={comun.enlace}>{codigoPedido(p.pedidoId)}</Link></td>
      <td>
        {p.empresaId === undefined ? empresa : <Link to={`/plataforma/empresas/${p.empresaId}`} className={comun.enlace}>{empresa}</Link>}
        <span className={comun.tenue}>{p.direccion}</span>
      </td>
    </>
  );
}

function FilaParada({ p, conEstado, ahora, fallida }: PropsFila) {
  return (
    <tr>
      <td className={comun.mono}>{p.orden + 1}</td>
      <td>{nombreTipo(p.tipo)}</td>
      <PedidoYEmpresa p={p} />
      <td className={comun.mono}>{kg(p.pesoKg)}</td>
      <td className={comun.mono}>{m3(p.volumenM3)}</td>
      <td className={comun.mono}>{p.horaEstimada ? hora(p.horaEstimada) : "—"}</td>
      {conEstado && <td><Insignia {...estadoParada({ hecha: p.completadaEn !== null, fallida }, ahora)} /><Hecha p={p} /></td>}
    </tr>
  );
}

function Paradas({ r }: { r: RutaDTO }) {
  const conEstado = r.estadoOperativo === "EN_CURSO" || r.estadoOperativo === "COMPLETADA";
  const actual = r.estadoOperativo === "EN_CURSO" ? paradaActual(r.paradas) : null;
  return (
    <table className={comun.tabla} aria-label="Paradas" tabIndex={0}>
      <thead><tr><th>#</th><th>Tipo</th><th>Pedido</th><th>Empresa</th><th>Peso</th><th>Volumen</th><th>Hora</th>{conEstado && <th>Estado</th>}</tr></thead>
      <tbody>{r.paradas.map((p, i) => <FilaParada key={p.orden} p={p} conEstado={conEstado} ahora={i === actual} fallida={entregaFallida(p, r.paradas)} />)}</tbody>
    </table>
  );
}

function Carga({ r }: { r: RutaDTO }) {
  const ocupacion = {
    capacidadPesoKg: r.capacidadPesoKg, capacidadVolumenM3: r.capacidadVolumenM3,
    cargas: r.paradas.filter((p) => p.tipo === "RECOGIDA").map((p) => ({ etiqueta: codigoPedido(p.pedidoId), pesoKg: p.pesoKg, volumenM3: p.volumenM3 })),
  };
  const pesoUsado = ocupacion.cargas.reduce((s, c) => s + c.pesoKg, 0);
  const volUsado = ocupacion.cargas.reduce((s, c) => s + c.volumenM3, 0);
  return (
    <>
      <section aria-labelledby="carga" className={`${comun.tarjeta} ${estilos.seccion}`}>
        <h2 id="carga">Carga en orden inverso a la entrega</h2>
        <ol className={estilos.carga}>
          {ordenCarga(r.paradas).map((o) => (
            <li key={o.pedidoId}>
              <span className={estilos.puesto}>{`SE CARGA ${o.seCarga}º`}</span>
              <span className={comun.mono}>{codigoPedido(o.pedidoId)}</span>
              <span className={estilos.nota}>{`sale ${o.sale}º`}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="capacidad" className={`${comun.tarjeta} ${estilos.seccion}`}>
        <h2 id="capacidad">Capacidad final</h2>
        <p className={estilos.capacidad}>{`Peso ${kg(pesoUsado)} / ${kg(r.capacidadPesoKg)} · ${porcentaje(pesoUsado / r.capacidadPesoKg)} · Volumen ${m3(volUsado)} / ${m3(r.capacidadVolumenM3)} · ${porcentaje(volUsado / r.capacidadVolumenM3)}`}</p>
        <CamionCarga ocupacion={ocupacion} />
      </section>
    </>
  );
}

function Resumen({ r, incidencia }: { r: RutaDTO; incidencia: boolean }) {
  const { plataforma } = useBases();
  return (
    <dl className={`${comun.tarjeta} ${estilos.datos}`}>
      {plataforma && r.transportista && (
        <Dato rotulo="TRANSPORTISTA"><Link to={`/plataforma/aprobaciones/${r.transportista.id}`} className={comun.enlace}>{r.transportista.nombre}</Link></Dato>
      )}
      <Dato rotulo="CONDUCTOR">{r.conductor?.nombre ?? "Sin conductor"}</Dato>
      <Dato rotulo="ESTADO"><span><Insignia {...estadoRuta({ ...r, incidenciaAbierta: incidencia })} /></span><span>{`${r.progreso.hechas} de ${r.progreso.total} paradas`}</span></Dato>
      <Costo r={r} />
      <Ganancia r={r} />
    </dl>
  );
}

function Vista({ r, incidencia }: { r: RutaDTO; incidencia: boolean }) {
  const paradasMapa = useMemo(() => r.paradas.map((p) => ({ ...p, propia: true })), [r.paradas]); // estable: el mapa no se redibuja
  const base = useBases().rutas;
  // El conductor ya sabe dónde está: el seguimiento es para el transportista y la plataforma.
  const rol = useSesion().usuario?.rol;
  const seguir = r.estadoOperativo === "EN_CURSO" && rol !== "CONDUCTOR";
  const camion = usePosicionCamion(useCallback(() => posicionDeRuta(r.id), [r.id]), seguir);
  return (
    <div className={comun.pagina}>
      <header className={cabecera.encabezado}>
        <div>
          <h1>{codigoRuta(r.id)}</h1>
          <p>{`${fechaLarga(r.fechaRecogida)} · salida ${hora(r.horaSalida)} · ${r.placa} · ${r.paradas.length} paradas · ${km(r.distanciaTotalKm)}`}</p>
        </div>
        <div className={cabecera.acciones}>
          <RechazarRuta r={r} />
          <Link to={base} className={comun.enlace}>Volver a rutas</Link>
        </div>
      </header>
      <Resumen r={r} incidencia={incidencia} />
      {r.estadoOperativo === "EN_CONSOLIDACION" && <p className={estilos.aviso}>Las horas se calculan al cerrar la ruta</p>}
      <div className={`${comun.tarjeta} ${estilos.seccion}`}>
        <MapaRuta paradas={paradasMapa} camion={camion} />
        {seguir && <p className={comun.tenue}>{textoUbicacion(camion)}</p>}
      </div>
      <div className={`${comun.tarjeta} ${estilos.seccion}`}><h2>Paradas</h2><Paradas r={r} /></div>
      <Carga r={r} />
    </div>
  );
}

// RF-05.4: detalle de una ruta (sin endpoint por id: se busca en la lista).
export function DetalleRuta() {
  const { id } = useParams();
  const { plataforma } = useBases();
  const { datos, error, recargar } = useDatos(() => cargarRutas(plataforma), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const ruta = datos.rutas.find((r) => String(r.id) === id);
  return ruta ? <Vista r={ruta} incidencia={datos.conIncidencia.has(ruta.id)} /> : <p>Ruta no encontrada</p>;
}
