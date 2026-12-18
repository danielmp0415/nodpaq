import { useEffect, useState } from "react";
import { EllipsisVertical, Package, Printer, Route, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { listarPedidos } from "../../api/pedidos";
import { listarSucursales } from "../../api/sucursales";
import type { EstadoPedido, PedidoDTO, Sucursal } from "../../api/tipos";
import campo from "../../componentes/Campo.module.css";
import { Campo } from "../../componentes/Campo";
import { Encabezado, type PropsEncabezado } from "../../componentes/Encabezado";
import { Paginacion } from "../../componentes/Paginacion";
import { estadoPedido, Insignia } from "../../componentes/Insignia";
import { Precio } from "../../componentes/Precio";
import { codigoPedido, codigoRuta, fechaCorta, kg, m3 } from "../../lib/formato";
import { useBases } from "../../lib/bases";
import { trayecto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { useSesion } from "../../sesion/sesion";
import { ErrorAlCargar } from "../Errores";
import { ConfirmarCancelacion } from "./CancelarPedido";
import estilos from "./Pedidos.module.css";
import { Cargando } from "../../componentes/Cargando";

const ESTADOS: { valor: EstadoPedido; texto: string }[] = [
  { valor: "ASIGNADO", texto: "Asignado a ruta" },
  { valor: "PROGRAMADO", texto: "Programado" },
  { valor: "EN_TRANSITO", texto: "En tránsito" },
  { valor: "ENTREGADO", texto: "Entregado" },
  { valor: "EN_DEVOLUCION", texto: "En devolución" },
  { valor: "DEVUELTO", texto: "Devuelto" },
];

type Filtros = { estados: EstadoPedido[]; texto: string };

function coincide(p: PedidoDTO, { estados, texto }: Filtros) {
  const t = texto.trim().toLowerCase();
  return estados.includes(p.estado) && [codigoPedido(p.id), p.origen.direccion, p.destino.direccion].some((s) => s.toLowerCase().includes(t));
}

type Menu = { abierto: boolean; alternar: () => void; cerrar: () => void };

// Un solo menú abierto a la vez; se cierra con Escape o con un clic fuera de él.
function useMenuAbierto() {
  const [abierto, setAbierto] = useState<number | null>(null);
  useEffect(() => {
    if (abierto === null) return;
    const fuera = (e: MouseEvent) => !(e.target instanceof Element && e.target.closest(`[data-menu="${abierto}"]`)) && setAbierto(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(null);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  return (id: number): Menu => ({ abierto: abierto === id, alternar: () => setAbierto((a) => (a === id ? null : id)), cerrar: () => setAbierto(null) });
}

// `cancelar` solo llega si el pedido aún se puede cancelar y quien mira es el cliente.
function Acciones({ id, menu, cancelar }: { id: number; menu: Menu; cancelar?: () => void }) {
  const base = `${useBases().pedidos}/${id}`;
  return (
    <div className={estilos.menu} data-menu={id}>
      <button type="button" aria-label={`Acciones de ${codigoPedido(id)}`} aria-expanded={menu.abierto} onClick={menu.alternar}>
        <EllipsisVertical size={18} aria-hidden="true" />
      </button>
      {menu.abierto && (
        <ul>
          <li><Link to={base}><Package size={16} aria-hidden="true" />Ver resumen</Link></li>
          <li><Link to={`${base}/ruta`}><Route size={16} aria-hidden="true" />Ver plan de ruta</Link></li>
          <li><Link to={`${base}/recibo`}><Printer size={16} aria-hidden="true" />Ver recibo</Link></li>
          {cancelar && <li><button type="button" onClick={() => { menu.cerrar(); cancelar(); }}><XCircle size={16} aria-hidden="true" />Cancelar pedido</button></li>}
        </ul>
      )}
    </div>
  );
}

type Columnas = { conSucursal: boolean; conRuta: boolean };
type PropsFila = { p: PedidoDTO; columnas: Columnas; menu: Menu; cancelar?: () => void };

function Fila({ p, columnas: { conSucursal, conRuta }, menu, cancelar }: PropsFila) {
  const estado = estadoPedido(p.estado);
  return (
    <tr>
      <td className={estilos.mono}>{codigoPedido(p.id)}</td>
      {conSucursal && <td><strong>{p.sucursal?.nombre ?? "—"}</strong><span className={estilos.tenue}>{p.creadoPor.nombre}</span></td>}
      <td>{trayecto(p)}</td>
      <td className={estilos.tenue}>{`${kg(p.pesoKg)} · ${m3(p.volumenM3)}`}</td>
      <td className={estilos.mono}>{fechaCorta(p.fechaRecogida)}</td>
      {conRuta && <td className={estilos.mono}>{p.rutaId === null ? "—" : codigoRuta(p.rutaId)}</td>}
      <td><Insignia tono={estado.tono} texto={estado.texto} /></td>
      <td className={estilos.derecha}><Precio precio={p.precioCotizado} estado={p.estado} /></td>
      <td><Acciones id={p.id} menu={menu} cancelar={cancelar} /></td>
    </tr>
  );
}

const POR_PAGINA = 10;

type PropsTabla = { pedidos: PedidoDTO[]; conSucursal: boolean; pagina: number; ir: (pagina: number) => void; alCancelar: () => void };

// shortcut: pagina en el navegador sobre la lista completa; si los pedidos llegan a miles, paginar y filtrar en el backend
function Tabla({ pedidos, conSucursal, pagina, ir, alCancelar }: PropsTabla) {
  const menu = useMenuAbierto();
  const conRuta = useBases().plataforma;
  const [cancelando, setCancelando] = useState<PedidoDTO | null>(null);
  const titulos = ["Pedido", ...(conSucursal ? ["Sucursal"] : []), "Trayecto", "Carga", "Recogida", ...(conRuta ? ["Ruta"] : []), "Estado"];
  const actual = Math.min(pagina, Math.max(1, Math.ceil(pedidos.length / POR_PAGINA))); // p. ej. tras cancelar el último de la página
  const visibles = pedidos.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA);
  const cancelable = (p: PedidoDTO) => (!conRuta && p.cargoCancelacion ? () => setCancelando(p) : undefined);
  return (
    <div className={estilos.tarjeta}>
      <table className={estilos.tabla}>
        <thead><tr>{titulos.map((c) => <th key={c}>{c}</th>)}<th className={estilos.derecha}>Precio</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>
          {visibles.map((p) => <Fila key={p.id} p={p} columnas={{ conSucursal, conRuta }} menu={menu(p.id)} cancelar={cancelable(p)} />)}
          {pedidos.length === 0 && <tr><td colSpan={titulos.length + 2} className={estilos.vacioFiltros}>Ningún pedido coincide con los filtros.</td></tr>}
        </tbody>
      </table>
      <Paginacion pagina={actual} total={pedidos.length} porPagina={POR_PAGINA} ir={ir} />
      {cancelando?.cargoCancelacion && (
        <ConfirmarCancelacion pedido={cancelando} cargo={cancelando.cargoCancelacion} alCerrar={() => setCancelando(null)}
          alCancelar={() => { setCancelando(null); alCancelar(); }} />
      )}
    </div>
  );
}

type PropsFiltros = { filtros: Filtros; cambiar: (f: Filtros) => void };

function FiltrosPedidos({ filtros, cambiar }: PropsFiltros) {
  const alternar = (e: EstadoPedido) =>
    cambiar({ ...filtros, estados: filtros.estados.includes(e) ? filtros.estados.filter((x) => x !== e) : [...filtros.estados, e] });
  return (
    <>
      <Campo etiqueta="Buscar por código o dirección" placeholder="PED-" value={filtros.texto} onChange={(e) => cambiar({ ...filtros, texto: e.target.value })} />
      <fieldset className={estilos.estados}>
        <legend>Estado</legend>
        {ESTADOS.map((e) => (
          <label key={e.valor}><input type="checkbox" checked={filtros.estados.includes(e.valor)} onChange={() => alternar(e.valor)} />{e.texto}</label>
        ))}
      </fieldset>
    </>
  );
}

type PropsSucursal = { sucursales: Sucursal[]; valor: string; elegir: (id: string) => void };

function FiltroSucursal({ sucursales, valor, elegir }: PropsSucursal) {
  return (
    <div className={campo.campo}>
      <label htmlFor="filtro-sucursal">Sucursal</label>
      <select id="filtro-sucursal" value={valor} onChange={(e) => elegir(e.target.value)}>
        <option value="">Todas las sucursales</option>
        {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
      </select>
    </div>
  );
}

const Vacio = () => (
  <div className={`${estilos.tarjeta} ${estilos.vacio}`}>
    <Package size={32} strokeWidth={1.5} aria-hidden="true" />
    <h2>Aún no tienes pedidos</h2>
    <p>Crea tu primer pedido y lo juntamos con otros que van en la misma dirección.</p>
    <Link to="/empresa/pedidos/nuevo" className={estilos.crear}>Crear pedido</Link>
  </div>
);

// Al recargar se sigue mostrando la lista anterior (no se desmonta el filtro ni pierde el foco).
function useConservar<T>(datos: T | null) {
  const [previo, setPrevio] = useState(datos);
  if (datos !== null && datos !== previo) setPrevio(datos);
  return datos ?? previo;
}

// AC: la sucursal se filtra en el backend (?sucursal= en la URL → ?sucursalId=); estado y texto, aquí.
function useListado(esAdmin: boolean) {
  const [params, setParams] = useSearchParams();
  const sucursal = esAdmin ? (params.get("sucursal") ?? "") : "";
  const pedidos = useDatos(() => listarPedidos(Number(sucursal) || undefined), [sucursal]);
  const sucursales = useDatos(() => (esAdmin ? listarSucursales() : Promise.resolve([])), [esAdmin]);
  const lista = useConservar(pedidos.datos);
  const recargar = () => { pedidos.recargar(); sucursales.recargar(); };
  const elegir = (id: string) => setParams(id ? { sucursal: id } : {});
  return { pedidos: lista, sucursales: sucursales.datos ?? [], error: pedidos.error ?? sucursales.error, recargar, sucursal, elegir };
}

const TEXTO_PLATAFORMA: PropsEncabezado = { titulo: "Pedidos", texto: "Todos los pedidos de la plataforma, con su sucursal y quién los creó.", sinNuevo: true };

function textos(usuario: ReturnType<typeof useSesion>["usuario"], vacio: boolean): PropsEncabezado {
  if (usuario?.rol === "ADMIN_PLATAFORMA") return TEXTO_PLATAFORMA;
  const esAdmin = usuario?.rol === "ADMIN_CLIENTE";
  const titulo = esAdmin ? "Pedidos" : `Pedidos de la sucursal ${usuario?.sucursal ?? ""}`;
  if (vacio) return { titulo, texto: "Aquí verás tus pedidos, con su estado y su precio." };
  return { titulo, texto: esAdmin ? "Pedidos de todas las sucursales y quién los creó." : "No ves los de otras sucursales." };
}

export function Pedidos() {
  const { usuario } = useSesion();
  const esAdmin = usuario?.rol === "ADMIN_CLIENTE";
  const { plataforma } = useBases();
  const { pedidos, sucursales, error, recargar, sucursal, elegir } = useListado(esAdmin);
  const [filtros, setFiltros] = useState<Filtros>({ estados: ESTADOS.map((e) => e.valor), texto: "" });
  const [pagina, setPagina] = useState(1);
  const filtrar = (f: Filtros) => { setFiltros(f); setPagina(1); };
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!pedidos) return <Cargando />;
  const vacio = pedidos.length === 0 && !sucursal && !plataforma;
  return (
    <div className={estilos.pagina}>
      <Encabezado {...textos(usuario, vacio)} />
      {vacio ? <Vacio /> : (
        <>
          <div className={estilos.filtros}>
            {esAdmin && <FiltroSucursal sucursales={sucursales} valor={sucursal} elegir={(id) => { elegir(id); setPagina(1); }} />}
            <FiltrosPedidos filtros={filtros} cambiar={filtrar} />
          </div>
          <Tabla pedidos={pedidos.filter((p) => coincide(p, filtros))} conSucursal={esAdmin || plataforma} pagina={pagina} ir={setPagina} alCancelar={recargar} />
        </>
      )}
    </div>
  );
}
