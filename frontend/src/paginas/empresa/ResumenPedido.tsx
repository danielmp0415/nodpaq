import { useCallback } from "react";
import { Link } from "react-router";
import { obtenerFotoEntrega, obtenerRuta } from "../../api/pedidos";
import { nuloSi } from "../../api/cliente";
import type { Ocupacion, PedidoDTO } from "../../api/tipos";
import { CamionCarga } from "../../componentes/CamionCarga";
import {
  codigoRuta, decimal1, fechaCorta, fechaLarga, hora, kg, m3, moneda, porcentaje, porcentaje2, ventana,
} from "../../lib/formato";
import { useBases } from "../../lib/bases";
import { useDatos } from "../../lib/useDatos";
import { CalificarPedido } from "./CalificarPedido";
import { LineaEstado } from "./LineaEstado";
import { Fila, usePedido } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";
import comun from "./Pedidos.module.css";

const cuando = (iso: string) => `${fechaCorta(iso)} ${hora(iso)}`;
const PASO_ACTUAL: Record<PedidoDTO["estado"], number> = { ASIGNADO: 0, PROGRAMADO: 0, EN_TRANSITO: 1, ENTREGADO: 3, CANCELADO: -1 }; // ENTREGADO: el último paso ya está hecho

// Pasos de la línea temporal: en un pedido cancelado no se promete la hora prevista.
function pasosDe(p: PedidoDTO) {
  const prevista = p.estado !== "CANCELADO" && p.horaRecogidaEstimada && `previsto ${cuando(p.horaRecogidaEstimada)}`;
  return [
    { texto: "Asignado a ruta", detalle: cuando(p.creadoEn) },
    { texto: "En tránsito", detalle: p.recogidoEn ? cuando(p.recogidoEn) : prevista },
    { texto: "Entregado", detalle: p.entrega && cuando(p.entrega.en) },
  ];
}

function Estado({ p }: { p: PedidoDTO }) {
  const cancelado = p.estado === "CANCELADO";
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>ESTADO DEL PEDIDO</p>
      <LineaEstado pasos={pasosDe(p)} actual={PASO_ACTUAL[p.estado]} />
      {p.estado === "EN_TRANSITO" && p.recogidoEn && <p className={estilos.ayuda}>{`Recogido a las ${hora(p.recogidoEn)}`}</p>}
      {cancelado && <p className={estilos.ayuda}>Este pedido se canceló.</p>}
      {!cancelado && !p.recogidoEn && p.ventanaRecogida && <p className={estilos.ayuda}>{`Ventana garantizada de recogida: ${ventana(p.ventanaRecogida)}`}</p>}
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
function FotoEntrega({ id }: { id: number }) {
  const { datos: foto, error } = useDatos(() => nuloSi(404, obtenerFotoEntrega(id)), [id]);
  const mostrar = useCallback((img: HTMLImageElement | null) => {
    if (!img || !foto) return;
    const url = URL.createObjectURL(foto);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [foto]);
  if (error) return <p role="alert" className={estilos.ayuda}>{error}</p>;
  return foto ? <img ref={mostrar} className={estilos.foto} alt="Foto de la entrega" /> : null;
}

function Entrega({ id, entrega }: { id: number; entrega: NonNullable<PedidoDTO["entrega"]> }) {
  return (
    <section className={estilos.tarjeta}>
      <p className={estilos.rotulo}>ENTREGA</p>
      <Fila rotulo="Entregado">{`${fechaLarga(entrega.en)} · ${hora(entrega.en)}`}</Fila>
      <Fila rotulo="Recibió">{entrega.recibidoPor}</Fila>
      <Fila rotulo="Bultos">{entrega.bultosCompletos ? "Completos" : "Incompletos"}</Fila>
      {entrega.nota && <Fila rotulo="Nota">{entrega.nota}</Fila>}
      {entrega.tieneFoto && <FotoEntrega id={id} />}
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
      {p.entrega ? <Entrega id={p.id} entrega={p.entrega} /> : p.estado !== "ENTREGADO" && p.codigoEntrega && <CodigoEntrega codigo={p.codigoEntrega} />}
      <CalificarPedido pedido={p} />
      {p.transporte && p.rutaId !== null && <Transporte rutaId={p.rutaId} t={p.transporte} />}
      <Capacidad id={p.id} />
      <Datos p={p} />
    </>
  );
}
