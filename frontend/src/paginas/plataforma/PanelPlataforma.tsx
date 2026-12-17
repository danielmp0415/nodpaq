import type { ReactNode } from "react";
import { Link } from "react-router";
import { obtenerPanelPlataforma, type PanelPlataformaDTO } from "../../api/admin";
import cabecera from "../../componentes/Encabezado.module.css";
import { ListaCalificaciones } from "../../componentes/ListaCalificaciones";
import { hace } from "../../componentes/ListaIncidencias";
import { GraficoMensual, type Pestana } from "../../componentes/GraficoMensual";
import { AMARILLO, NEUTRO, pestanaPedidos } from "../../componentes/pestanasGrafico";
import { VolverAlMes } from "../../componentes/VolverAlMes";
import { codigoRuta, moneda, nombreMes, porcentaje } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useMes } from "../../lib/useMes";
import { useRecargarCada } from "../../lib/useRecargarCada";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "../transportista/Rutas.module.css";
import { TablaRutas } from "../transportista/RutasAsignadas";
import { EvolucionCalificaciones } from "./EvolucionCalificaciones";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";
import { Cifra, CifrasAnimadas } from "../../componentes/Odometro";

const Metrica = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}><p className={estilos.rotulo}>{rotulo}</p>{children}</div>
);

function Metricas({ p }: { p: PanelPlataformaDTO }) {
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS"><p className={estilos.grande}><Cifra texto={String(p.pedidosActivos)} /></p><p className={estilos.nota}>{`${p.enRuta} en ruta`}</p></Metrica>
      <Metrica rotulo="RUTAS DE HOY"><p className={estilos.grande}><Cifra texto={String(p.rutasHoy)} /></p><p className={estilos.nota}>{`${p.enCursoHoy} en curso · ${p.programadasHoy} programadas`}</p></Metrica>
      <Metrica rotulo="OCUPACIÓN PROMEDIO"><p className={estilos.grande}><Cifra texto={porcentaje(p.ocupacionPromedio)} /></p></Metrica>
      <Metrica rotulo="AHORRO GENERADO (HISTÓRICO)"><p className={estilos.dato}><Cifra texto={moneda(p.ahorroTotal)} /></p><p className={estilos.nota}>vs. envíos individuales</p></Metrica>
    </div>
  );
}

// Cada enlace lleva a la lista que explica el número.
function MetricasDinero({ p, mes }: { p: PanelPlataformaDTO; mes: string }) {
  const nombre = nombreMes(mes).toUpperCase();
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo={`COMISIÓN DE ${nombre}`}><p className={estilos.dato}><Cifra texto={moneda(p.comisionMes)} /></p><p className={estilos.nota}>rutas que salieron ese mes</p></Metrica>
      <Metrica rotulo={`COBRADO EN ${nombre}`}><p className={estilos.dato}><Cifra texto={moneda(p.cobradoMes)} /></p><Link to="/plataforma/cobros?vista=pagados" className={comun.enlace}>{`${p.cobrosMes} pago(s) procesado(s)`}</Link></Metrica>
      <Metrica rotulo="POR COBRAR A CLIENTES (AHORA)"><p className={estilos.dato}><Cifra texto={moneda(p.porCobrar)} /></p><Link to="/plataforma/cobros" className={comun.enlace}>Ir a cobros</Link></Metrica>
      <Metrica rotulo="POR PAGAR A TRANSPORTISTAS (AHORA)"><p className={estilos.dato}><Cifra texto={moneda(p.porPagarTransportistas)} /></p><Link to="/plataforma/liquidaciones" className={comun.enlace}>Ir a liquidaciones</Link></Metrica>
    </div>
  );
}

type Atencion = { titulo: string; detalle: ReactNode; a: string; accion: string };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Cada aviso aparece solo si su cuenta es mayor que cero.
function pendientes(p: PanelPlataformaDTO): Atencion[] {
  const { pendienteMasAntiguo: antiguo, ultimaIncidencia: u, ultimoErrorNavegador: e } = p;
  const ruta = u?.rutaId == null ? "Sin ruta" : <Link to={`/plataforma/rutas/${u.rutaId}`} className={comun.enlace}>{codigoRuta(u.rutaId)}</Link>;
  const avisos: [number, Atencion][] = [
    [p.transportistasPendientes, { titulo: `${plural(p.transportistasPendientes, "transportista espera", "transportistas esperan")} aprobación`, detalle: antiguo ? `El más antiguo se registró ${hace(antiguo)}.` : "", a: "/plataforma/aprobaciones", accion: "Revisar" }],
    [p.incidenciasAbiertas, { titulo: plural(p.incidenciasAbiertas, "incidencia abierta", "incidencias abiertas"), detalle: u ? <>{ruta}{`: ${u.tipo.nombre}.`}</> : "", a: "/plataforma/incidencias", accion: "Ver incidencias" }],
    [p.reclamosAbiertos, { titulo: plural(p.reclamosAbiertos, "reclamo de cliente sin resolver", "reclamos de clientes sin resolver"), detalle: "Faltantes o daños reportados después de la entrega.", a: "/plataforma/reclamos", accion: "Ver reclamos" }],
    [p.liquidacionesSinCuenta, { titulo: plural(p.liquidacionesSinCuenta, "liquidación no se puede pagar", "liquidaciones no se pueden pagar"), detalle: `${moneda(p.montoSinCuenta)} a transportistas sin cuenta bancaria.`, a: "/plataforma/liquidaciones", accion: "Ver liquidaciones" }],
    [p.transferenciasFallidas, { titulo: plural(p.transferenciasFallidas, "transferencia a transportista falló", "transferencias a transportistas fallaron"), detalle: `${moneda(p.montoFallido)} siguen pendientes; se reintentan el lunes o puedes pagarlas ya.`, a: "/plataforma/liquidaciones?vista=fallidas", accion: "Ver fallidas" }],
    [p.cobrosRechazados, { titulo: plural(p.cobrosRechazados, "cobro rechazado", "cobros rechazados"), detalle: `${moneda(p.montoRechazado)} que los clientes aún no pagan.`, a: "/plataforma/cobros", accion: "Revisar cobros" }],
    [p.erroresNavegador, { titulo: `${plural(p.erroresNavegador, "error", "errores")} en el navegador en las últimas 24 h`, detalle: e ? `El último, en ${e.ruta}.` : "", a: "/plataforma/errores", accion: "Ver errores" }],
  ];
  return avisos.filter(([n]) => n > 0).map(([, a]) => a);
}

function RequiereAtencion({ p }: { p: PanelPlataformaDTO }) {
  const items = pendientes(p);
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Requiere tu atención</h2>
      {items.length === 0 ? <p className={propios.nota}>Todo al día.</p> : (
        <ul className={propios.atencion}>
          {items.map((a) => (
            <li key={a.a}>
              <div><strong>{a.titulo}</strong><span className={propios.nota}>{a.detalle}</span></div>
              <Link to={a.a} className={comun.enlace}>{a.accion}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Grafico({ p, mes, elegir }: { p: PanelPlataformaDTO; mes: string; elegir: (m: string) => void }) {
  const pestanas: Pestana[] = [
    pestanaPedidos(p, mes),
    { id: "rutas", texto: "Rutas", series: [{ clave: "rutas", nombre: "Rutas", color: AMARILLO }], formato: String },
    { id: "ingresos", texto: "Ingresos", series: [{ clave: "comision", nombre: "Comisión", color: AMARILLO }, { clave: "cobrado", nombre: "Cobrado", color: NEUTRO }], formato: moneda },
  ];
  return (
    <div className={`${comun.tarjeta} ${estilos.seccion}`}>
      <h2>Actividad por mes</h2>
      <GraficoMensual datos={p.serie} pestanas={pestanas} mes={mes} elegir={elegir} />
    </div>
  );
}

// Cada respuesta trae el mes que pidió: los rótulos nunca nombran un mes con cifras de otro.
const cargarMes = (mes: string) => obtenerPanelPlataforma(mes).then((panel) => ({ mes, panel }));

// A1: lo que pasa hoy en la plataforma y lo que necesita revisión.
export function PanelPlataforma() {
  const { mes: pedido, elegir } = useMes();
  // Mientras llega otro mes se sigue viendo el anterior (con aria-busy), sin vaciar la página.
  const { ultimos, error, cargando, recargar } = useDatos(() => cargarMes(pedido), [pedido]);
  useRecargarCada(recargar, 60_000);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!ultimos) return <Cargando forma="panel" />;
  const { mes, panel } = ultimos;
  const conIncidencia = new Set(panel.rutasConIncidencia);
  return (
    <div className={propios.pagina} aria-busy={cargando}>
      <header className={cabecera.encabezado}><div><h1>Panel</h1><p>Lo que pasa hoy en la plataforma y lo que necesita tu revisión. Se actualiza cada minuto.</p></div><VolverAlMes /></header>
      <CifrasAnimadas clave="panel-plataforma"><Metricas p={panel} /><MetricasDinero p={panel} mes={mes} /></CifrasAnimadas>
      <Grafico p={panel} mes={mes} elegir={elegir} />
      <RequiereAtencion p={panel} />
      <div className={`${comun.tarjeta} ${estilos.seccion}`}>
        <h2>Rutas de hoy</h2>
        <TablaRutas rutas={panel.rutasDeHoy} conIncidencia={conIncidencia} vacio="No hay rutas hoy." rotulo="Rutas de hoy" />
      </div>
      <EvolucionCalificaciones />
      <ListaCalificaciones />
    </div>
  );
}
