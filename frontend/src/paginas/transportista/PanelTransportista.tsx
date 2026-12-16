import type { ReactNode } from "react";
import { Link } from "react-router";
import { listarCamiones } from "../../api/camiones";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import cabecera from "../../componentes/Encabezado.module.css";
import { codigoRuta, fechaCorta, hora } from "../../lib/formato";
import { resumenTransportista } from "../../lib/resumenes";
import { useDatos } from "../../lib/useDatos";
import { TablaRutas } from "./RutasAsignadas";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "./Rutas.module.css";
import { Cargando } from "../../componentes/Cargando";
import { Cifra, CifrasAnimadas } from "../../componentes/Odometro";

const Metrica = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}><p className={estilos.rotulo}>{rotulo}</p>{children}</div>
);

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

const cargar = () => Promise.all([listarRutas(), listarCamiones()]);

// RF-05.2: el transportista ve sus rutas y su flota de un vistazo.
export function PanelTransportista() {
  const { datos, error, recargar } = useDatos(cargar, []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando forma="panel" />;
  const activas = datos[0].filter((x) => x.estadoOperativo !== "COMPLETADA");
  const r = resumenTransportista(activas, datos[1], new Date());
  return (
    <CifrasAnimadas clave="panel-transportista">
    <div className={comun.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Panel</h1><p>Todas las rutas, camiones y conductores de tu empresa.</p></div>
      </header>
      <div className={estilos.metricas}>
        <Metrica rotulo="RUTAS ASIGNADAS">
          <p className={estilos.grande}><Cifra texto={String(r.rutas)} /></p>
          <p className={estilos.nota}>{`${r.programadas} ${r.programadas === 1 ? "programada" : "programadas"} · ${r.enCurso} en tránsito`}</p>
          <Link to="/transportista/rutas" className={comun.enlace}>Ver rutas</Link>
        </Metrica>
        <ProximaSalida r={r.proximaSalida} />
        <Metrica rotulo="CAMIONES">
          <p className={estilos.grande}><Cifra texto={String(r.camiones)} /></p>
          <p className={estilos.nota}>{`${r.disponibles} ${r.disponibles === 1 ? "disponible" : "disponibles"} · ${r.camiones - r.disponibles} con ruta`}</p>
          <Link to="/transportista/flota" className={comun.enlace}>Ver flota</Link>
        </Metrica>
      </div>
      <div className={`${comun.tarjeta} ${estilos.seccion}`}><h2>Rutas asignadas</h2><TablaRutas rutas={activas} /></div>
    </div>
    </CifrasAnimadas>
  );
}
