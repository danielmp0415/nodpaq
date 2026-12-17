import type { ReactNode } from "react";
import { Link } from "react-router";
import { obtenerPanelEmpresa } from "../../api/panel";
import { listarPedidos } from "../../api/pedidos";
import type { PanelEmpresaDTO, PedidoDTO, SucursalPanel } from "../../api/tipos";
import { Encabezado } from "../../componentes/Encabezado";
import { GraficoMensual, type Pestana } from "../../componentes/GraficoMensual";
import { estadoPedido, Insignia } from "../../componentes/Insignia";
import { AMARILLO, NEUTRO, pestanaPedidos } from "../../componentes/pestanasGrafico";
import { Precio } from "../../componentes/Precio";
import { VolverAlMes } from "../../componentes/VolverAlMes";
import { codigoPedido, fechaCorta, hora, moneda, nombreMes, porcentaje } from "../../lib/formato";
import { nombreCorto, trayecto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { useMes } from "../../lib/useMes";
import { useSesion } from "../../sesion/sesion";
import { ErrorAlCargar } from "../Errores";
import comun from "./Pedidos.module.css";
import estilos from "./PanelEmpresa.module.css";
import { Cargando } from "../../componentes/Cargando";
import { Cifra, CifrasAnimadas } from "../../componentes/Odometro";

type PropsMetrica = { rotulo: string; children: ReactNode };
const Metrica = ({ rotulo, children }: PropsMetrica) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}><p className={estilos.rotulo}>{rotulo}</p>{children}</div>
);

const plural = (n: number, palabra: string) => `${n} ${palabra}${n === 1 ? "" : palabra.endsWith("l") ? "es" : "s"}`;

function ProximaRecogida({ p }: { p: PedidoDTO | null }) {
  if (!p) return <Metrica rotulo="PRÓXIMA RECOGIDA"><p className={estilos.nota}>Sin recogidas programadas</p></Metrica>;
  const cuando = [fechaCorta(p.fechaRecogida), ...(p.horaRecogidaEstimada ? [hora(p.horaRecogidaEstimada)] : [])].join(" · ");
  return (
    <Metrica rotulo="PRÓXIMA RECOGIDA">
      <p className={estilos.dato}>{cuando}</p>
      <p className={estilos.nota}><span className={comun.mono}>{codigoPedido(p.id)}</span> {nombreCorto(p.origen.direccion)}</p>
      <Link to={`/empresa/pedidos/${p.id}/ruta`} className={comun.enlace}>Ver plan de ruta</Link>
    </Metrica>
  );
}

function MetricasSucursal({ panel, total, mes }: { panel: PanelEmpresaDTO; total: number | null; mes: string }) {
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS">
        <p className={estilos.grande}><Cifra texto={String(panel.pedidosActivos)} /></p>
        <p className={estilos.nota}>{`${panel.asignados} asignados a ruta · ${panel.enTransito} en tránsito`}</p>
      </Metrica>
      <ProximaRecogida p={panel.proximaRecogida} />
      <Metrica rotulo={`GASTO DE ${nombreMes(mes).toUpperCase()}`}>
        <p className={estilos.dato}><Cifra texto={moneda(panel.gastoMes)} /></p>
        <p className={estilos.nota}>{`Ahorro: ${moneda(panel.ahorroMes)}`}</p>
      </Metrica>
      <Metrica rotulo="AHORRO ACUMULADO (HISTÓRICO)">
        <p className={estilos.ahorro}><Cifra texto={moneda(panel.ahorroTotal)} /></p>
        <p className={estilos.nota}>{["vs. envío individual", ...(total === null ? [] : [plural(total, "pedido")])].join(" · ")}</p>
      </Metrica>
    </div>
  );
}

function MetricasEmpresa({ panel, mes }: { panel: PanelEmpresaDTO; mes: string }) {
  const conActivos = (panel.porSucursal ?? []).filter((s) => s.pedidosActivos > 0).length;
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS">
        <p className={estilos.grande}><Cifra texto={String(panel.pedidosActivos)} /></p>
        <p className={estilos.nota}>{`En ${plural(conActivos, "sucursal")}`}</p>
      </Metrica>
      <Metrica rotulo={`GASTO DE ${nombreMes(mes).toUpperCase()}`}>
        <p className={estilos.dato}><Cifra texto={moneda(panel.gastoMes)} /></p>
        <p className={estilos.nota}>{`Ahorro: ${moneda(panel.ahorroMes)}`}</p>
      </Metrica>
      <Metrica rotulo="OCUPACIÓN MEDIA">
        <p className={estilos.grande}><Cifra texto={porcentaje(panel.ocupacionMedia)} /></p>
        <p className={estilos.nota}>De las rutas donde viajó tu carga</p>
      </Metrica>
      <Metrica rotulo="USUARIOS"><p className={estilos.grande}><Cifra texto={String(panel.usuarios ?? 0)} /></p></Metrica>
    </div>
  );
}

type PropsSeccion = { titulo: string; texto?: string; accion: ReactNode; children: ReactNode };
const Seccion = ({ titulo, texto, accion, children }: PropsSeccion) => (
  <section className={`${comun.tarjeta} ${estilos.seccion}`}>
    <div className={estilos.tituloSeccion}><div><h2>{titulo}</h2>{texto && <p className={estilos.nota}>{texto}</p>}</div>{accion}</div>
    {children}
  </section>
);

const FilaSucursal = ({ s }: { s: SucursalPanel }) => (
  <tr>
    <td><strong>{s.nombre}</strong><span className={comun.tenue}>{s.direccion}</span></td>
    <td className={comun.mono}>{s.usuarios}</td>
    <td className={comun.mono}>{s.pedidosActivos}</td>
    <td className={`${comun.mono} ${comun.derecha}`}>{moneda(s.gastoMes)}</td>
    <td className={`${comun.mono} ${comun.derecha}`}>{moneda(s.ahorroMes)}</td>
    <td className={`${comun.mono} ${comun.derecha}`}>{moneda(s.ahorroTotal)}</td>
    <td className={comun.derecha}><Link to={`/empresa/pedidos?sucursal=${s.id}`} className={comun.enlace}>Ver pedidos</Link></td>
  </tr>
);

const PorSucursal = ({ filas, mes }: { filas: SucursalPanel[]; mes: string }) => (
  <Seccion titulo="Por sucursal" texto={`Gasto y pedidos de ${nombreMes(mes)}; el ahorro acumulado suma todos los meses.`} accion={<Link to="/empresa/sucursales" className={comun.enlace}>Administrar sucursales</Link>}>
    <table className={comun.tabla} aria-label="Por sucursal">
      <thead><tr><th>Sucursal</th><th>Usuarios</th><th>Pedidos activos</th><th className={comun.derecha}>{`Gasto de ${nombreMes(mes)}`}</th><th className={comun.derecha}>{`Ahorro de ${nombreMes(mes)}`}</th><th className={comun.derecha}>Ahorro acumulado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
      <tbody>{filas.map((s) => <FilaSucursal key={s.id} s={s} />)}</tbody>
    </table>
  </Seccion>
);

function FilaReciente({ p, conSucursal }: { p: PedidoDTO; conSucursal: boolean }) {
  const estado = estadoPedido(p.estado);
  return (
    <tr>
      <td><Link to={`/empresa/pedidos/${p.id}`} className={comun.mono}>{codigoPedido(p.id)}</Link></td>
      {conSucursal && <td>{p.sucursal?.nombre ?? "—"}</td>}
      <td>{trayecto(p)}</td>
      <td className={comun.mono}>{fechaCorta(p.fechaRecogida)}</td>
      <td><Insignia tono={estado.tono} texto={estado.texto} /></td>
      <td className={comun.derecha}><Precio precio={p.precioCotizado} estado={p.estado} /></td>
    </tr>
  );
}

const Recientes = ({ pedidos, conSucursal }: { pedidos: PedidoDTO[]; conSucursal: boolean }) => (
  <Seccion titulo="Pedidos recientes" texto={conSucursal ? "De todas las sucursales." : undefined} accion={<Link to="/empresa/pedidos" className={comun.enlace}>Ver todos</Link>}>
    <table className={comun.tabla} aria-label="Pedidos recientes">
      <thead><tr><th>Pedido</th>{conSucursal && <th>Sucursal</th>}<th>Trayecto</th><th>Recogida</th><th>Estado</th><th className={comun.derecha}>Precio</th></tr></thead>
      <tbody>{pedidos.map((p) => <FilaReciente key={p.id} p={p} conSucursal={conSucursal} />)}</tbody>
    </table>
  </Seccion>
);

// El panel no trae cuántos pedidos suma el ahorro acumulado: CLIENTE lo cuenta con GET /pedidos.
// Ese conteo es opcional: si falla, el panel se muestra igual, sin "· n pedidos".
// Devuelve también el mes pedido: los rótulos nombran siempre el mes de las cifras que se ven.
async function cargar({ esAdmin, mes }: { esAdmin: boolean; mes: string }): Promise<{ mes: string; panel: PanelEmpresaDTO; total: number | null }> {
  const total = esAdmin ? Promise.resolve(null) : listarPedidos().then((p) => p.length, () => null);
  const [panel, n] = await Promise.all([obtenerPanelEmpresa(mes), total]);
  return { mes, panel, total: n };
}

type Vista = { panel: PanelEmpresaDTO; total: number | null; nombre: string; mes: string; elegir: (m: string) => void };

function Grafico({ panel, mes, elegir }: Pick<Vista, "panel" | "mes" | "elegir">) {
  const pestanas: Pestana[] = [
    pestanaPedidos(panel, mes),
    { id: "ingresos", texto: "Ingresos", series: [{ clave: "gasto", nombre: "Gasto", color: AMARILLO }, { clave: "ahorro", nombre: "Ahorro", color: NEUTRO }], formato: moneda },
  ];
  return (
    <Seccion titulo="Actividad por mes" accion={null}>
      <GraficoMensual datos={panel.serie} pestanas={pestanas} mes={mes} elegir={elegir} />
    </Seccion>
  );
}

const VistaEmpresa = (v: Vista) => (
  <>
    <Encabezado titulo="Panel de la empresa" texto={`Todas las sucursales de ${v.nombre} en un vistazo.`}><VolverAlMes /></Encabezado>
    <MetricasEmpresa panel={v.panel} mes={v.mes} />
    <Grafico panel={v.panel} mes={v.mes} elegir={v.elegir} />
    <PorSucursal filas={v.panel.porSucursal ?? []} mes={v.mes} />
    <Recientes pedidos={v.panel.recientes} conSucursal />
  </>
);

const VistaSucursal = (v: Vista) => (
  <>
    <Encabezado titulo="Panel" texto={`Pedidos de la sucursal ${v.nombre}: activos, próxima recogida y ahorro.`}><VolverAlMes /></Encabezado>
    <MetricasSucursal panel={v.panel} total={v.total} mes={v.mes} />
    <Grafico panel={v.panel} mes={v.mes} elegir={v.elegir} />
    <Recientes pedidos={v.panel.recientes} conSucursal={false} />
  </>
);

export function PanelEmpresa() {
  const { usuario } = useSesion();
  const esAdmin = usuario?.rol === "ADMIN_CLIENTE";
  const { mes, elegir } = useMes();
  // Mientras llega otro mes se sigue viendo el anterior (con aria-busy), sin vaciar la página.
  const { ultimos, error, cargando, recargar } = useDatos(() => cargar({ esAdmin, mes }), [esAdmin, mes]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!ultimos) return <Cargando forma="panel" />;
  const nombre = (esAdmin ? usuario?.organizacion : usuario?.sucursal) ?? "";
  const vista = { ...ultimos, nombre, elegir };
  return (
    <CifrasAnimadas clave="panel-empresa">
      <div className={comun.pagina} aria-busy={cargando}>
        {esAdmin ? <VistaEmpresa {...vista} /> : <VistaSucursal {...vista} />}
      </div>
    </CifrasAnimadas>
  );
}
