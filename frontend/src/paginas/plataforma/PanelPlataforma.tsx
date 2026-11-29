import type { ReactNode } from "react";
import { Link } from "react-router";
import { obtenerPanelPlataforma, type PanelPlataformaDTO } from "../../api/admin";
import { listarIncidencias } from "../../api/incidencias";
import cabecera from "../../componentes/Encabezado.module.css";
import { ListaCalificaciones } from "../../componentes/ListaCalificaciones";
import { hace } from "../../componentes/ListaIncidencias";
import { codigoRuta, moneda, porcentaje } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import estilos from "../transportista/Rutas.module.css";
import { TablaRutas } from "../transportista/RutasAsignadas";
import { EvolucionCalificaciones } from "./EvolucionCalificaciones";
import propios from "./Plataforma.module.css";

const Metrica = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}><p className={estilos.rotulo}>{rotulo}</p>{children}</div>
);

function Metricas({ p }: { p: PanelPlataformaDTO }) {
  return (
    <div className={estilos.metricas}>
      <Metrica rotulo="PEDIDOS ACTIVOS"><p className={estilos.grande}>{p.pedidosActivos}</p><p className={estilos.nota}>{`${p.enRuta} en ruta`}</p></Metrica>
      <Metrica rotulo="RUTAS DE HOY"><p className={estilos.grande}>{p.rutasHoy}</p><p className={estilos.nota}>{`${p.enCursoHoy} en curso · ${p.programadasHoy} programadas`}</p></Metrica>
      <Metrica rotulo="OCUPACIÓN PROMEDIO"><p className={estilos.grande}>{porcentaje(p.ocupacionPromedio)}</p></Metrica>
      <Metrica rotulo="AHORRO GENERADO"><p className={estilos.dato}>{moneda(p.ahorroTotal)}</p><p className={estilos.nota}>vs. envíos individuales</p></Metrica>
    </div>
  );
}

type Atencion = { titulo: string; detalle: string; a: string; accion: string };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function pendientes(p: PanelPlataformaDTO): Atencion[] {
  const { transportistasPendientes: n, pendienteMasAntiguo: antiguo, incidenciasAbiertas: i, ultimaIncidencia: u } = p;
  const ruta = u?.rutaId == null ? "Sin ruta" : codigoRuta(u.rutaId);
  return [
    ...(n > 0 ? [{ titulo: `${plural(n, "transportista espera", "transportistas esperan")} aprobación`, detalle: antiguo ? `El más antiguo se registró ${hace(antiguo)}.` : "", a: "/plataforma/aprobaciones", accion: "Revisar" }] : []),
    ...(i > 0 ? [{ titulo: plural(i, "incidencia abierta", "incidencias abiertas"), detalle: u ? `${ruta}: ${u.tipo.nombre}.` : "", a: "/plataforma/incidencias", accion: "Ver incidencias" }] : []),
  ];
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

const cargar = () => Promise.all([obtenerPanelPlataforma(), listarIncidencias(true)]);

// A1: lo que pasa hoy en la plataforma y lo que necesita revisión.
export function PanelPlataforma() {
  const { datos, error, recargar } = useDatos(cargar, []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const [panel, abiertas] = datos;
  const conIncidencia = new Set(abiertas.flatMap((i) => (i.rutaId === null ? [] : [i.rutaId])));
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Panel</h1><p>Lo que pasa hoy en la plataforma y lo que necesita tu revisión.</p></div></header>
      <Metricas p={panel} />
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
