import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { mensajeDeError, nuloSi } from "../../api/cliente";
import { cotizarEdicion, editarPedido, obtenerPedido } from "../../api/pedidos";
import type { Cotizacion, NuevoPedido, PedidoDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { Cargando } from "../../componentes/Cargando";
import { codigoPedido, hora } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar, PedidoNoEncontrado } from "../Errores";
import {
  conHorario, Cotizado, destinatarioDe, fechaMinima, horarioDe, Horarios, Medidas, QuienRecibe, useValores, VACIO, validar,
  validarDestinatario, type Errores, type Valores,
} from "./NuevoPedido";
import estilos from "./NuevoPedido.module.css";

const hm = (iso: string | undefined) => (iso ? hora(iso) : "");

const ventanas = ({ ventanaRecogida: r, ventanaEntrega: e }: PedidoDTO) => ({
  recogidaDesde: hm(r?.inicio), recogidaHasta: hm(r?.fin), entregaDesde: hm(e?.inicio), entregaHasta: hm(e?.fin),
});
const quienRecibe = ({ destinatario: d }: PedidoDTO) => ({ nombre: d?.nombre ?? "", telefono: d?.telefono ?? "", correo: d?.correo ?? "" });

const inicial = (p: PedidoDTO): Valores => ({
  ...VACIO, peso: String(p.pesoKg), volumen: String(p.volumenM3), bultos: String(p.bultos), fecha: p.fechaRecogida,
  descripcion: p.descripcion ?? "", ...quienRecibe(p), ...ventanas(p),
});

/** Con la ruta abierta se manda todo (y se vuelve a planificar); cerrada, solo quién recibe y la descripción. */
function cambiosDe(v: Valores, completo: boolean): Partial<NuevoPedido> {
  const datos = { destinatario: destinatarioDe(v), descripcion: v.descripcion.trim() };
  if (!completo) return datos;
  const medidas = { pesoKg: Number(v.peso), volumenM3: Number(v.volumen), bultos: Number(v.bultos), fechaRecogida: v.fecha };
  return { ...datos, ...medidas, horario: conHorario(v) ? horarioDe(v) : {} };
}

function useEditar(p: PedidoDTO, completo: boolean) {
  const navegar = useNavigate();
  const { valores, enlazar } = useValores(inicial(p));
  const [errores, setErrores] = useState<Errores>({});
  const [estado, setEstado] = useState({ enviando: false, error: "", cotizacion: null as Cotizacion | null });
  const revisar = (conDestinatario: boolean) => {
    const f = { origen: p.origen, destino: p.destino, valores };
    const nuevos = completo ? validar(f, fechaMinima()) : validarDestinatario(valores);
    if (!conDestinatario) for (const k of ["nombre", "telefono"] as const) delete nuevos[k];
    setErrores(nuevos);
    return Object.keys(nuevos).length === 0;
  };
  const correr = (fn: () => Promise<void>) => {
    setEstado((e) => ({ ...e, enviando: true, error: "" }));
    fn().catch((err: unknown) => setEstado((e) => ({ ...e, enviando: false, error: mensajeDeError(err) })));
  };
  const cotizar = () => revisar(false) && correr(async () => {
    const cotizacion = await cotizarEdicion(p.id, cambiosDe(valores, true));
    setEstado({ enviando: false, error: "", cotizacion });
  });
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    if (revisar(true)) correr(async () => { await editarPedido(p.id, cambiosDe(valores, completo)); void navegar(`/empresa/pedidos/${p.id}`); });
  };
  return { valores, enlazar, errores, estado, cotizar, guardar };
}

function Formulario({ pedido }: { pedido: PedidoDTO }) {
  const completo = pedido.estado === "ASIGNADO";
  const { valores, enlazar, errores, estado, cotizar, guardar } = useEditar(pedido, completo);
  return (
    <form className={`${estilos.tarjeta} ${estilos.formulario}`} onSubmit={guardar} noValidate>
      {completo
        ? <><Medidas enlazar={enlazar} errores={errores} /><Horarios enlazar={enlazar} /></>
        : <p className={estilos.nota}>La ruta ya cerró: solo puedes cambiar quién recibe y la descripción.</p>}
      <Campo etiqueta="Descripción de la carga (opcional)" maxLength={255} {...enlazar("descripcion")} />
      <QuienRecibe enlazar={enlazar} errores={errores} />
      {estado.cotizacion && <Cotizado c={estado.cotizacion} conHoras={conHorario(valores)} />}
      {estado.error && <p role="alert" className={estilos.error}>{estado.error}</p>}
      <div className={estilos.acciones}>
        {completo && <Boton type="button" variante="secundario" cargando={estado.enviando} onClick={cotizar}>Ver precio nuevo</Boton>}
        <Boton type="submit" cargando={estado.enviando}>Guardar cambios</Boton>
        <Link to={`/empresa/pedidos/${pedido.id}`} className={estilos.cancelar}>Cancelar</Link>
      </div>
    </form>
  );
}

// RF-02.10: editar no cobra cargo. Las direcciones no se cambian aquí (sí por la API).
export function EditarPedido() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => nuloSi(404, obtenerPedido(id)).then((pedido) => ({ pedido })), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const { pedido } = datos;
  if (!pedido) return <PedidoNoEncontrado />;
  const editable = pedido.estado === "ASIGNADO" || pedido.estado === "PROGRAMADO";
  return (
    <div className={estilos.pagina}>
      <nav className={estilos.migas} aria-label="Ruta de navegación">
        <Link to="/empresa/pedidos">Pedidos</Link><span>›</span><Link to={`/empresa/pedidos/${id}`}>{codigoPedido(id)}</Link><span>›</span><strong>Editar</strong>
      </nav>
      <header><h1>{`Editar ${codigoPedido(id)}`}</h1></header>
      {editable ? <Formulario pedido={pedido} /> : <p className={estilos.nota}>Este pedido ya no se puede editar.</p>}
    </div>
  );
}
