import type { ReactNode } from "react";
import { Link } from "react-router";
import { obtenerPanelEmpresa } from "../../api/panel";
import type { PanelEmpresaDTO, PedidoDTO, PedidoEnCamino, PorAtender, SucursalPanel } from "../../api/tipos";
import { Encabezado } from "../../componentes/Encabezado";
import { GraficoMensual, type Pestana } from "../../componentes/GraficoMensual";
import { estadoPedido, Insignia } from "../../componentes/Insignia";
import { AMARILLO, NEUTRO, pestanaPedidos } from "../../componentes/pestanasGrafico";
import { Precio } from "../../componentes/Precio";
import { RequiereAtencion, type Aviso } from "../../componentes/RequiereAtencion";
import { Variacion } from "../../componentes/Variacion";
import { VolverAlMes } from "../../componentes/VolverAlMes";
import { codigoPedido, diaLocal, fechaCorta, hora, moneda, nombreMes, porcentaje } from "../../lib/formato";
import { nombreCorto, plural, trayecto } from "../../lib/texto";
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

const GastoDelMes = ({ panel, mes }: { panel: PanelEmpresaDTO; mes: string }) => (
  <Metrica rotulo={`GASTO DE ${nombreMes(mes).toUpperCase()}`}>
    <p className={estilos.dato}><Cifra texto={moneda(panel.gastoMes)} /></p>
    <Variacion serie={panel.serie} clave="gasto" mes={mes} />
    <p className={estilos.nota}>{`Ahorro: ${moneda(panel.ahorroMes)}`}</p>
    <Variacion serie={panel.serie} clave="ahorro" mes={mes} prefijo="Ahorro: " />
  </Metrica>
);

function AhorroAcumulado({ panel }: { panel: PanelEmpresaDTO }) {
  const menos = panel.individualTotal > 0 ? panel.ahorroTotal / panel.individualTotal : 0;
  const texto = menos > 0 ? `Pagaste ${porcentaje(menos)} menos que enviando solo` : "vs. envío individual";
  return (
    <Metrica rotulo="AHORRO ACUMULADO (HISTÓRICO)">
      <p className={estilos.ahorro}><Cifra texto={moneda(panel.ahorroTotal)} /></p>
      <p className={estilos.nota}>{`${texto} · ${plural(panel.totalPedidos, "pedido", "pedidos")}`}</p>
    </Metrica>
  );
}

const PuntualidadDelMes = ({ panel: { puntualidad: p }, mes }: { panel: PanelEmpresaDTO; mes: string }) => (
  <Metrica rotulo={`PUNTUALIDAD DE ${nombreMes(mes).toUpperCase()}`}>
    <p className={estilos.grande}>{p.puntualidad === null ? "—" : <Cifra texto={porcentaje(p.puntualidad)} />}</p>
    <p className={estilos.nota}>{p.puntualidad === null ? "Sin entregas ese mes" : `de ${plural(p.entregas, "entrega llegó", "entregas llegaron")} a tiempo`}</p>
  </Metrica>
);

function MetricasSucursal({ panel, mes }: { panel: PanelEmpresaDTO; mes: string }) {
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS">
        <p className={estilos.grande}><Cifra texto={String(panel.pedidosActivos)} /></p>
        <p className={estilos.nota}>{`${panel.asignados} asignados a ruta · ${panel.enTransito} en tránsito`}</p>
      </Metrica>
      <ProximaRecogida p={panel.proximaRecogida} />
      <GastoDelMes panel={panel} mes={mes} />
      <AhorroAcumulado panel={panel} />
      <PuntualidadDelMes panel={panel} mes={mes} />
    </div>
  );
}

function MetricasEmpresa({ panel, mes }: { panel: PanelEmpresaDTO; mes: string }) {
  const conActivos = (panel.porSucursal ?? []).filter((s) => s.pedidosActivos > 0).length;
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS">
        <p className={estilos.grande}><Cifra texto={String(panel.pedidosActivos)} /></p>
        <p className={estilos.nota}>{`En ${plural(conActivos, "sucursal", "sucursales")}`}</p>
      </Metrica>
      <GastoDelMes panel={panel} mes={mes} />
      <Metrica rotulo="OCUPACIÓN MEDIA">
        <p className={estilos.grande}><Cifra texto={porcentaje(panel.ocupacionMedia)} /></p>
        <p className={estilos.nota}>De las rutas donde viajó tu carga</p>
      </Metrica>
      <AhorroAcumulado panel={panel} />
      <PuntualidadDelMes panel={panel} mes={mes} />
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

/** "hoy 15:40"; otro día, "Vie 20 nov · 15:40". */
const llegada = (iso: string | null) => {
  if (iso === null) return "Por confirmar";
  return diaLocal(iso) === diaLocal(new Date().toISOString()) ? `hoy ${hora(iso)}` : `${fechaCorta(iso)} · ${hora(iso)}`;
};

const EnCamino = ({ pedidos, conSucursal }: { pedidos: PedidoEnCamino[]; conSucursal: boolean }) => (
  <Seccion titulo="En camino" accion={null}>
    {pedidos.length === 0 ? <p className={estilos.nota}>Ningún pedido va en camino ahora.</p> : (
      <table className={comun.tabla} aria-label="En camino">
        <thead><tr><th>Pedido</th>{conSucursal && <th>Sucursal</th>}<th>Trayecto</th><th>Llega</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <td><Link to={`/empresa/pedidos/${p.id}`} className={comun.mono}>{codigoPedido(p.id)}</Link></td>
              {conSucursal && <td>{p.sucursal?.nombre ?? "—"}</td>}
              <td>{trayecto(p)}</td>
              <td className={comun.mono}>{llegada(p.horaEntregaEstimada)}</td>
              <td className={comun.derecha}><Link to={`/empresa/pedidos/${p.id}/ruta`} className={comun.enlace}>Ver en el mapa</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </Seccion>
);

const Recientes = ({ pedidos, conSucursal }: { pedidos: PedidoDTO[]; conSucursal: boolean }) => (
  <Seccion titulo="Pedidos recientes" texto={conSucursal ? "De todas las sucursales." : undefined} accion={<Link to="/empresa/pedidos" className={comun.enlace}>Ver todos</Link>}>
    <table className={comun.tabla} aria-label="Pedidos recientes">
      <thead><tr><th>Pedido</th>{conSucursal && <th>Sucursal</th>}<th>Trayecto</th><th>Recogida</th><th>Estado</th><th className={comun.derecha}>Precio</th></tr></thead>
      <tbody>{pedidos.map((p) => <FilaReciente key={p.id} p={p} conSucursal={conSucursal} />)}</tbody>
    </table>
  </Seccion>
);

/** Aviso sobre pedidos: lleva al más antiguo; al resolverlo, el siguiente ocupa su lugar. */
const dePedidos = ({ n, pedidoId }: PorAtender, { titulo, detalle, accion }: { titulo: string; detalle: string; accion: string }): Aviso => ({
  n, titulo, detalle: n > 1 && pedidoId !== null ? `${detalle} El más antiguo es ${codigoPedido(pedidoId)}.` : detalle, a: `/empresa/pedidos/${pedidoId ?? ""}`, accion,
});

const avisosDe = (p: PanelEmpresaDTO): Aviso[] => [
  { n: p.cobrosRechazados ?? 0, titulo: plural(p.cobrosRechazados ?? 0, "cobro rechazado", "cobros rechazados"), detalle: `${moneda(p.montoRechazado ?? 0)} por pagar. Reintenta desde el recibo.`, a: "/empresa/facturacion", accion: "Ver facturas" },
  { n: Number(p.sinTarjeta ?? false), titulo: "Falta una tarjeta predeterminada", detalle: "Sin ella no podemos cobrar tus pedidos.", a: "/empresa/perfil", accion: "Registrar tarjeta" },
  dePedidos(p.enDevolucion, { titulo: plural(p.enDevolucion.n, "pedido en devolución", "pedidos en devolución"), detalle: "No se pudo entregar: la carga vuelve al punto de recogida.", accion: "Ver devolución" }),
  dePedidos(p.conReclamo, { titulo: plural(p.conReclamo.n, "reclamo abierto", "reclamos abiertos"), detalle: "La plataforma lo está revisando.", accion: "Ver reclamo" }),
  dePedidos(p.sinCalificar, { titulo: plural(p.sinCalificar.n, "pedido entregado sin calificar", "pedidos entregados sin calificar"), detalle: "Cuéntanos cómo estuvo el servicio.", accion: "Calificar" }),
  { n: p.usuariosInvitados ?? 0, titulo: plural(p.usuariosInvitados ?? 0, "invitación sin aceptar", "invitaciones sin aceptar"), detalle: "Puedes reenviarla desde Usuarios.", a: "/empresa/usuarios", accion: "Ver usuarios" },
];

// Devuelve también el mes pedido: los rótulos nombran siempre el mes de las cifras que se ven.
const cargar = (mes: string) => obtenerPanelEmpresa(mes).then((panel) => ({ mes, panel }));

type Vista = { panel: PanelEmpresaDTO; nombre: string; mes: string; elegir: (m: string) => void };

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
    <RequiereAtencion avisos={avisosDe(v.panel)} />
    <EnCamino pedidos={v.panel.enCamino} conSucursal />
    <MetricasEmpresa panel={v.panel} mes={v.mes} />
    <Grafico panel={v.panel} mes={v.mes} elegir={v.elegir} />
    <PorSucursal filas={v.panel.porSucursal ?? []} mes={v.mes} />
    <Recientes pedidos={v.panel.recientes} conSucursal />
  </>
);

const VistaSucursal = (v: Vista) => (
  <>
    <Encabezado titulo="Panel" texto={`Pedidos de la sucursal ${v.nombre}: activos, próxima recogida y ahorro.`}><VolverAlMes /></Encabezado>
    <RequiereAtencion avisos={avisosDe(v.panel)} />
    <EnCamino pedidos={v.panel.enCamino} conSucursal={false} />
    <MetricasSucursal panel={v.panel} mes={v.mes} />
    <Grafico panel={v.panel} mes={v.mes} elegir={v.elegir} />
    <Recientes pedidos={v.panel.recientes} conSucursal={false} />
  </>
);

export function PanelEmpresa() {
  const { usuario } = useSesion();
  const esAdmin = usuario?.rol === "ADMIN_CLIENTE";
  const { mes, elegir } = useMes();
  // Mientras llega otro mes se sigue viendo el anterior (con aria-busy), sin vaciar la página.
  const { ultimos, error, cargando, recargar } = useDatos(() => cargar(mes), [mes]);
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
