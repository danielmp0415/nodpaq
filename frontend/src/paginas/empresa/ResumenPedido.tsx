import { useCallback } from "react";
import { Link } from "react-router";
import { obtenerFotoEntrega, obtenerFotoIntento, obtenerFotoRecogida, obtenerRuta } from "../../api/pedidos";
import { nuloSi } from "../../api/cliente";
import type { IncidenciaPedido, Intento, Ocupacion, PedidoDTO, Recogida } from "../../api/tipos";
import { Insignia } from "../../componentes/Insignia";
import { CamionCarga } from "../../componentes/CamionCarga";
import {
  codigoRuta, decimal1, fechaLarga, hora, kg, m3, moneda, MOTIVOS_NO_ENTREGA, porcentaje, porcentaje2, ventana,
} from "../../lib/formato";
import { useBases } from "../../lib/bases";
import { PASO_ACTUAL, pasosPedido } from "../../lib/pasosPedido";
import { useDatos } from "../../lib/useDatos";
import { CalificarPedido } from "./CalificarPedido";
import { ReclamoPedido } from "./ReclamoPedido";
import { LineaEstado } from "./LineaEstado";
import { Fila, usePedido } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";
import comun from "./Pedidos.module.css";

function Ventanas({ p }: { p: PedidoDTO }) {
  const recogida = !p.recogidoEn && p.ventanaRecogida && `Ventana de recogida: ${ventana(p.ventanaRecogida)}`;
  const entrega = !p.entrega && p.ventanaEntrega && `Ventana de entrega: ${ventana(p.ventanaEntrega)}`;
  return [recogida, entrega].filter(Boolean).map((t) => <p key={t as string} className={estilos.ayuda}>{t}</p>);
}

function Estado({ p }: { p: PedidoDTO }) {
  const cancelado = p.estado === "CANCELADO";
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>ESTADO DEL PEDIDO</p>
      <LineaEstado pasos={pasosPedido({ ...p, entregadoEn: p.entrega?.en ?? null })} actual={PASO_ACTUAL[p.estado]} />
      {p.estado === "EN_TRANSITO" && p.recogidoEn && <p className={estilos.ayuda}>{`Recogido a las ${hora(p.recogidoEn)}`}</p>}
      {cancelado && <p className={estilos.ayuda}>Este pedido se canceló.</p>}
      {!cancelado && <Ventanas p={p} />}
    </section>
  );
}

const CodigoEntrega = ({ codigo }: { codigo: string }) => (
  <section className={estilos.tarjeta}>
    <p className={estilos.rotulo}>CÓDIGO DE ENTREGA</p>
    <p className={estilos.codigoEntrega}>{codigo}</p>
    <p className={estilos.ayuda}>Entrégale este código a quien reciba la mercancía</p>
  </section>
);

// Llega por la API (con la sesión) como Blob; la URL temporal se libera al desmontar la imagen.
type PropsFoto = { id: number; obtener: (id: number) => Promise<Blob>; alt: string };
export function Foto({ id, obtener, alt }: PropsFoto) {
  const { datos: foto, error } = useDatos(() => nuloSi(404, obtener(id)), [id, obtener]);
  const mostrar = useCallback((img: HTMLImageElement | null) => {
    if (!img || !foto) return;
    const url = URL.createObjectURL(foto);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [foto]);
  if (error) return <p role="alert" className={estilos.ayuda}>{error}</p>;
  return foto ? <img ref={mostrar} className={estilos.foto} alt={alt} /> : null;
}

function Entrega({ id, entrega }: { id: number; entrega: NonNullable<PedidoDTO["entrega"]> }) {
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>ENTREGA</p>
      <Fila rotulo="Entregado">{`${fechaLarga(entrega.en)} · ${hora(entrega.en)}`}</Fila>
      <Fila rotulo="Recibió">{entrega.recibidoPor}</Fila>
      <Fila rotulo="Bultos">{entrega.bultosCompletos ? "Completos" : "Incompletos"}</Fila>
      {entrega.nota && <Fila rotulo="Nota">{entrega.nota}</Fila>}
      {entrega.tieneFoto && <Foto id={id} obtener={obtenerFotoEntrega} alt="Foto de la entrega" />}
    </section>
  );
}

// RF-07.7: lo que contó el conductor al recoger; la nota explica una diferencia con los bultos del pedido.
function Recogida({ p, r }: { p: PedidoDTO; r: Recogida }) {
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>RECOGIDA</p>
      <Fila rotulo="Bultos">{`${r.bultos} de ${p.bultos}`}</Fila>
      {r.nota && <Fila rotulo="Nota">{r.nota}</Fila>}
      {r.tieneFoto && <Foto id={p.id} obtener={obtenerFotoRecogida} alt="Foto de la recogida" />}
    </section>
  );
}

// RF-07.6: no se pudo entregar; la carga vuelve (o ya volvió) al punto de recogida y el envío se cobra completo.
function Intento({ id, intento: i }: { id: number; intento: Intento }) {
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>NO SE PUDO ENTREGAR</p>
      <Fila rotulo="Intento">{`${fechaLarga(i.en)} · ${hora(i.en)}`}</Fila>
      <Fila rotulo="Motivo">{MOTIVOS_NO_ENTREGA[i.motivo]}</Fila>
      {i.nota && <Fila rotulo="Nota">{i.nota}</Fila>}
      {i.devueltoEn ? (
        <><Fila rotulo="Devuelto">{`${fechaLarga(i.devueltoEn)} · ${hora(i.devueltoEn)}`}</Fila><Fila rotulo="Recibió">{i.devueltoA ?? ""}</Fila></>
      ) : <p className={estilos.ayuda}>La carga vuelve al punto de recogida al final de la ruta.</p>}
      {i.tieneFoto && <Foto id={id} obtener={obtenerFotoIntento} alt="Foto del intento de entrega" />}
    </section>
  );
}

function Incidencia({ i }: { i: IncidenciaPedido }) {
  const abierta = i.estado === "ABIERTA";
  return (
    <li>
      <Fila rotulo={i.tipo}><Insignia tono={abierta ? "secundario" : "exito"} texto={i.estado} /></Fila>
      <Fila rotulo="Reportada">{`${fechaLarga(i.creadaEn)} · ${hora(i.creadaEn)}`}</Fila>
      {i.resueltaEn && <Fila rotulo="Resuelta">{`${fechaLarga(i.resueltaEn)} · ${hora(i.resueltaEn)}`}</Fila>}
      {i.notaResolucion && <Fila rotulo="Nota">{i.notaResolucion}</Fila>}
    </li>
  );
}

// Lo que pasó en la ruta (también con otros pedidos); el detalle del conductor no llega al cliente.
function Incidencias({ lista }: { lista: IncidenciaPedido[] }) {
  return (
    <section className={estilos.tarjeta} aria-label="Incidencias">
      <p className={estilos.rotulo}>INCIDENCIAS</p>
      <ul className={estilos.lista}>{lista.map((i) => <Incidencia key={i.creadaEn + i.tipo} i={i} />)}</ul>
    </section>
  );
}

const suma = (o: Ocupacion, campo: "pesoKg" | "volumenM3") => o.cargas.reduce((s, c) => s + c[campo], 0);

function Capacidad({ id }: { id: number }) {
  const { datos: plan, error } = useDatos(() => obtenerRuta(id), [id]);
  if (error) return <p role="alert" className={estilos.ayuda}>{error}</p>;
  if (!plan) return null;
  const { ocupacion: o } = plan;
  const uso = `Peso ${porcentaje(suma(o, "pesoKg") / o.capacidadPesoKg)} · Volumen ${porcentaje(suma(o, "volumenM3") / o.capacidadVolumenM3)}`;
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>{`CAPACIDAD DE LA RUTA ${codigoRuta(plan.rutaId)}`}<span>{uso}</span></p>
      <CamionCarga ocupacion={o} />
    </section>
  );
}

/** La plataforma navega a la ruta y al transportista; el cliente solo los ve. */
function Transporte({ rutaId, t }: { rutaId: number; t: NonNullable<PedidoDTO["transporte"]> }) {
  const { plataforma } = useBases();
  const enlace = (a: string, texto: string) => (plataforma ? <Link to={a} className={comun.enlace}>{texto}</Link> : texto);
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>TRANSPORTE</p>
      <Fila rotulo="Ruta">{enlace(`/plataforma/rutas/${rutaId}`, codigoRuta(rutaId))}</Fila>
      <Fila rotulo="Transportista">{enlace(`/plataforma/aprobaciones/${t.transportista.id}`, t.transportista.nombre)}</Fila>
      <Fila rotulo="Conductor">{t.conductor}</Fila>
      <Fila rotulo="Camión">{t.placa}</Fila>
    </section>
  );
}

function Datos({ p }: { p: PedidoDTO }) {
  const recogida = [fechaLarga(p.fechaRecogida), ...(p.horaRecogidaEstimada ? [hora(p.horaRecogidaEstimada)] : [])].join(" · ");
  return (
    <div className={estilos.columnas}>
      <section className={estilos.tarjeta}>
        <p className={estilos.rotulo}>DATOS DEL PEDIDO</p>
        <Fila rotulo="Origen">{p.origen.direccion}</Fila>
        <Fila rotulo="Destino">{p.destino.direccion}</Fila>
        <Fila rotulo="Peso">{kg(p.pesoKg)}</Fila>
        <Fila rotulo="Volumen">{m3(p.volumenM3)}</Fila>
        <Fila rotulo="Bultos">{p.bultos}</Fila>
        <Fila rotulo="Recogida estimada">{recogida}</Fila>
      </section>
      <section className={estilos.tarjeta}>
        <p className={estilos.rotulo}>PRECIO</p>
        <Fila rotulo="Tu ton-km">{decimal1(p.tonKm)}</Fila>
        <Fila rotulo="Participación en la ruta">{porcentaje2(p.participacion)}</Fila>
        <Fila rotulo="Envío individual">{moneda(p.precioIndividual)}</Fila>
        <Fila rotulo="Ahorro vs. envío individual" className={estilos.ahorro}>{moneda(p.ahorro)}</Fila>
      </section>
    </div>
  );
}

// 09a: estado, código de entrega (o la entrega ya hecha), calificación, capacidad de la ruta, datos y precio.
export function ResumenPedido() {
  const p = usePedido();
  return (
    <>
      <Estado p={p} />
      {p.recogida && <Recogida p={p} r={p.recogida} />}
      {p.intento && <Intento id={p.id} intento={p.intento} />}
      {p.entrega ? <Entrega id={p.id} entrega={p.entrega} /> : !p.intento && p.estado !== "ENTREGADO" && p.codigoEntrega && <CodigoEntrega codigo={p.codigoEntrega} />}
      {p.incidencias.length > 0 && <Incidencias lista={p.incidencias} />}
      <CalificarPedido pedido={p} />
      <ReclamoPedido pedido={p} />
      {p.transporte && p.rutaId !== null && <Transporte rutaId={p.rutaId} t={p.transporte} />}
      <Capacidad id={p.id} />
      <Datos p={p} />
    </>
  );
}
