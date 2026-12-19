import { Link } from "react-router";
import { obtenerPanelTransportista, type PanelTransportistaDTO, type ResumenDocumentos } from "../../api/panel";
import type { RutaDTO } from "../../api/rutas";
import { Cargando } from "../../componentes/Cargando";
import cabecera from "../../componentes/Encabezado.module.css";
import { GraficoMensual, type Pestana } from "../../componentes/GraficoMensual";
import { Cifra, CifrasAnimadas } from "../../componentes/Odometro";
import { AMARILLO, pestanaRutas } from "../../componentes/pestanasGrafico";
import { Metrica } from "../../componentes/Metrica";
import { RequiereAtencion, type Aviso } from "../../componentes/RequiereAtencion";
import { Variacion } from "../../componentes/Variacion";
import { VolverAlMes } from "../../componentes/VolverAlMes";
import { codigoRuta, decimal1, fechaCorta, hora, moneda, nombreMes, porcentaje } from "../../lib/formato";
import { plural } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { useMes } from "../../lib/useMes";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "./Rutas.module.css";
import { TablaPuntualidad } from "./TablaPuntualidad";
import { TablaRutas } from "./RutasAsignadas";

function ProximaSalida({ r }: { r: RutaDTO | null }) {
  if (!r) return <Metrica rotulo="PRÓXIMA SALIDA"><p className={estilos.nota}>Sin salidas programadas</p></Metrica>;
  return (
    <Metrica rotulo="PRÓXIMA SALIDA">
      <p className={estilos.dato}>{`${fechaCorta(r.fechaRecogida)} · ${hora(r.horaSalida)}`}</p>
      <p className={estilos.nota}>{`${codigoRuta(r.id)} · ${r.placa}`}</p>
      <Link to={`/transportista/rutas/${r.id}`} className={comun.enlace}>Ver ruta</Link>
    </Metrica>
  );
}

const porRevisar = (d: ResumenDocumentos) => d.vencidos + d.porVencer + d.sinFecha;
const detalleDocumentos = (d: ResumenDocumentos) => [
  d.vencidos > 0 && `${plural(d.vencidos, "vencido", "vencidos")}: no reciben rutas`,
  d.porVencer > 0 && `${d.porVencer} por vencer en 30 días`,
  d.sinFecha > 0 && `${d.sinFecha} sin fecha registrada`,
].filter(Boolean).join(" · ");

const avisosDe = (p: PanelTransportistaDTO): Aviso[] => [
  { n: p.rutasAtrasadas, titulo: plural(p.rutasAtrasadas, "ruta atrasada", "rutas atrasadas"), detalle: "Ya pasó su hora de salida y siguen sin iniciarse.", a: "/transportista/rutas", accion: "Ver atrasadas" },
  { n: p.reclamosPorResponder, titulo: plural(p.reclamosPorResponder, "reclamo por responder", "reclamos por responder"), detalle: "La plataforma lee tu respuesta antes de resolverlo.", a: "/transportista/reclamos", accion: "Responder" },
  { n: Number(p.sinCuentaBancaria), titulo: "Falta tu cuenta bancaria", detalle: "Sin ella no te podemos pagar.", a: "/transportista/perfil", accion: "Registrarla" },
  { n: p.transferenciasFallidas, titulo: plural(p.transferenciasFallidas, "transferencia falló", "transferencias fallaron"), detalle: `${moneda(p.montoFallido)} siguen pendientes; se reintentan el lunes. Revisa tu cuenta bancaria.`, a: "/transportista/ganancias", accion: "Ver ganancias" },
  { n: p.conductoresInvitados, titulo: plural(p.conductoresInvitados, "conductor no ha aceptado su invitación", "conductores no han aceptado su invitación"), detalle: "No reciben rutas hasta elegir su contraseña.", a: "/transportista/conductores", accion: "Ver invitaciones" },
  { n: p.camionesFuera, titulo: plural(p.camionesFuera, "camión no disponible hoy", "camiones no disponibles hoy"), a: "/transportista/flota", accion: "Ver camiones" },
  { n: p.conductoresFuera, titulo: plural(p.conductoresFuera, "conductor no disponible hoy", "conductores no disponibles hoy"), a: "/transportista/conductores", accion: "Ver conductores" },
  { n: porRevisar(p.seguros), titulo: plural(porRevisar(p.seguros), "camión con el seguro por revisar", "camiones con el seguro por revisar"), detalle: detalleDocumentos(p.seguros), a: "/transportista/flota", accion: "Revisar seguros" },
  { n: porRevisar(p.licencias), titulo: plural(porRevisar(p.licencias), "conductor con la licencia por revisar", "conductores con la licencia por revisar"), detalle: detalleDocumentos(p.licencias), a: "/transportista/conductores", accion: "Revisar licencias" },
];

const Operacion = ({ p }: { p: PanelTransportistaDTO }) => (
  <div className={estilos.metricas}>
    <Metrica rotulo="RUTAS ASIGNADAS">
      <p className={estilos.grande}><Cifra texto={String(p.rutas)} /></p>
      <p className={estilos.nota}>{`${plural(p.programadas, "programada", "programadas")} · ${p.enCurso} en tránsito`}</p>
      <Link to="/transportista/rutas" className={comun.enlace}>Ver rutas</Link>
    </Metrica>
    <ProximaSalida r={p.proximaSalida} />
    <Metrica rotulo="CAMIONES">
      <p className={estilos.grande}><Cifra texto={String(p.camiones)} /></p>
      <p className={estilos.nota}>{`${plural(p.disponibles, "disponible", "disponibles")} · ${p.camiones - p.disponibles} con ruta o fuera de servicio`}</p>
      <Link to="/transportista/flota" className={comun.enlace}>Ver flota</Link>
    </Metrica>
  </div>
);

function DineroYCalidad({ p, mes }: { p: PanelTransportistaDTO; mes: string }) {
  const nombre = nombreMes(mes).toUpperCase();
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo={`GANANCIA NETA DE ${nombre}`}>
        <p className={estilos.dato}><Cifra texto={moneda(p.netoMes)} /></p>
        <Variacion serie={p.serie} clave="neto" mes={mes} />
        <p className={estilos.nota}>rutas completadas que salieron ese mes</p>
      </Metrica>
      <Metrica rotulo="POR COBRAR (AHORA)">
        <p className={estilos.dato}><Cifra texto={moneda(p.porCobrar)} /></p>
        <p className={estilos.nota}>{`${moneda(p.netoEstimado)} más, estimado en rutas activas`}</p>
        <Link to="/transportista/ganancias" className={comun.enlace}>Ir a ganancias</Link>
      </Metrica>
      <Metrica rotulo={`OCUPACIÓN DE ${nombre}`}>
        <p className={estilos.grande}><Cifra texto={porcentaje(p.ocupacionMes)} /></p>
        <p className={estilos.nota}>promedio de las rutas que ya salieron</p>
      </Metrica>
      <Metrica rotulo="NOTA DE TUS CONDUCTORES">
        <p className={estilos.grande}>{p.calificacion === null ? "—" : <Cifra texto={decimal1(p.calificacion)} />}</p>
        <p className={estilos.nota}>{p.calificacion === null ? "Sin calificaciones" : `de 5 · ${plural(p.calificaciones, "calificación", "calificaciones")}`}</p>
      </Metrica>
    </div>
  );
}

const pestanas: Pestana[] = [
  pestanaRutas,
  { id: "ganancia", texto: "Ganancia neta", series: [{ clave: "neto", nombre: "Ganancia neta", color: AMARILLO }], formato: moneda },
  { id: "ocupacion", texto: "Ocupación", series: [{ clave: "ocupacion", nombre: "Ocupación", color: AMARILLO }], formato: porcentaje, formatoEje: porcentaje },
];

// Cada respuesta trae el mes que pidió: los rótulos nunca nombran un mes con cifras de otro.
const cargar = (mes: string) => obtenerPanelTransportista(mes).then((panel) => ({ mes, panel }));

// RF-05.2: el transportista ve lo que tiene que atender, sus rutas, su flota y su dinero de un vistazo.
export function PanelTransportista() {
  const { mes: pedido, elegir } = useMes();
  const { ultimos, error, cargando, recargar } = useDatos(() => cargar(pedido), [pedido]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!ultimos) return <Cargando forma="panel" />;
  const { mes, panel } = ultimos;
  return (
    <CifrasAnimadas clave="panel-transportista">
      <div className={comun.pagina} aria-busy={cargando}>
        <header className={cabecera.encabezado}>
          <div><h1>Panel</h1><p>Todas las rutas, camiones y conductores de tu empresa.</p></div><VolverAlMes />
        </header>
        <RequiereAtencion avisos={avisosDe(panel)} />
        <Operacion p={panel} />
        <DineroYCalidad p={panel} mes={mes} />
        <div className={`${comun.tarjeta} ${estilos.seccion}`}><h2>Rutas asignadas</h2><TablaRutas rutas={panel.rutasActivas} /></div>
        <TablaPuntualidad total={panel.puntualidad} filas={panel.puntualidadPorConductor} mes={mes} />
        <div className={`${comun.tarjeta} ${estilos.seccion}`}><h2>Actividad por mes</h2><GraficoMensual datos={panel.serie} pestanas={pestanas} mes={mes} elegir={elegir} /></div>
      </div>
    </CifrasAnimadas>
  );
}
