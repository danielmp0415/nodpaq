import type { ReactNode } from "react";
import { Link } from "react-router";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import { estadoRuta, Insignia } from "../../componentes/Insignia";
import { codigoRuta, diaLocal, fechaCorta, hora, km } from "../../lib/formato";
import { paradaActual } from "../../lib/paradaActual";
import { nombreCorto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import { hoy } from "./RutaDeHoy";
import estilos from "./RutaDeHoy.module.css";

const DIA_MS = 864e5;

const recorrido = (r: RutaDTO) =>
  `${nombreCorto(r.paradas[0]?.direccion ?? "")} → ${nombreCorto(r.paradas[r.paradas.length - 1]?.direccion ?? "")}`;

function Hoy({ r }: { r: RutaDTO }) {
  const i = paradaActual(r.paradas);
  const sig = i === null ? undefined : r.paradas[i];
  const proxima = sig ? ` · próxima: ${sig.contacto.empresa}${sig.horaEstimada ? `, ${hora(sig.horaEstimada)}` : ""}` : "";
  const { hechas, total } = r.progreso;
  return (
    <div className={estilos.hoy}>
      <div className={estilos.hoyCabecera}>
        <div>
          <h3>{`Hoy · Ruta ${codigoRuta(r.id)}`}</h3>
          <p>{`${fechaCorta(r.fechaRecogida)} · salida ${hora(r.horaSalida)} · camión ${r.placa} · ${r.paradas.length} paradas · ${km(r.distanciaTotalKm)}`}</p>
        </div>
        <Insignia {...estadoRuta(r)} />
      </div>
      <div className={estilos.avance}>
        <progress className={estilos.progreso} max={total} value={hechas} aria-label="Progreso de la ruta" />
        <span>{`${hechas} de ${total} paradas hechas${proxima}`}</span>
      </div>
      <Link className={estilos.principal} to="/conductor">Continuar ruta</Link>
    </div>
  );
}

function Proximas({ rutas }: { rutas: RutaDTO[] }) {
  return (
    <table className={comun.tabla}>
      <thead><tr><th>Ruta</th><th>Salida</th><th>Camión</th><th>Recorrido</th><th>Paradas</th></tr></thead>
      <tbody>
        {rutas.map((r) => (
          <tr key={r.id}>
            <td className={comun.mono}>{codigoRuta(r.id)}</td>
            <td className={comun.mono}>{`${fechaCorta(r.fechaRecogida)} · ${hora(r.horaSalida)}`}</td>
            <td className={comun.mono}>{r.placa}</td>
            <td>{recorrido(r)}</td>
            <td>{`${r.paradas.length} · ${km(r.distanciaTotalKm)}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Completadas({ rutas }: { rutas: RutaDTO[] }) {
  return (
    <table className={comun.tabla}>
      <thead><tr><th>Ruta</th><th>Fecha</th><th>Camión</th><th>Recorrido</th><th>Entregas</th><th>Estado</th></tr></thead>
      <tbody>
        {rutas.map((r) => {
          const entregas = r.paradas.filter((p) => p.tipo === "ENTREGA");
          return (
            <tr key={r.id}>
              <td className={comun.mono}>{codigoRuta(r.id)}</td>
              <td className={comun.mono}>{fechaCorta(r.fechaRecogida)}</td>
              <td className={comun.mono}>{r.placa}</td>
              <td>{recorrido(r)}</td>
              <td>{`${entregas.filter((p) => p.completadaEn).length} de ${entregas.length}`}</td>
              <td><Insignia {...estadoRuta(r)} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Seccion({ titulo, nota, vacio, hay, children }: { titulo: string; nota?: string; vacio: string; hay: boolean; children: ReactNode }) {
  return (
    <section aria-label={titulo} className={`${comun.tarjeta} ${estilos.seccion}`}>
      <h2>{titulo}</h2>
      {nota && <p className={estilos.nota}>{nota}</p>}
      {hay ? <div className={estilos.desplazable}>{children}</div> : <p className={estilos.aviso}>{vacio}</p>}
    </section>
  );
}

// Las fechas "YYYY-MM-DD" se comparan como texto.
function separar(rutas: RutaDTO[]) {
  const desde = diaLocal(new Date(Date.now() - 7 * DIA_MS).toISOString());
  const completada = (r: RutaDTO) => r.estadoOperativo === "COMPLETADA";
  return {
    hoy: rutas.filter((r) => r.fechaRecogida === hoy() && !completada(r)),
    proximas: rutas.filter((r) => r.fechaRecogida > hoy()),
    completadas: rutas.filter((r) => completada(r) && r.fechaRecogida >= desde && r.fechaRecogida <= hoy()),
  };
}

// C1: mi ruta de hoy, las próximas y las completadas de la última semana.
export function MisRutas() {
  const { datos, error, recargar } = useDatos(() => listarRutas(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const g = separar(datos);
  return (
    <div className={estilos.pagina}>
      <header className={estilos.encabezado}><div><h1>Mis rutas</h1><p>Solo las rutas que te asignaron.</p></div></header>
      <section aria-label="Ruta de hoy" className={estilos.seccion}>
        <h2>Ruta de hoy</h2>
        {g.hoy.length === 0 ? <p className={estilos.aviso}>No tienes rutas para hoy</p> : g.hoy.map((r) => <Hoy key={r.id} r={r} />)}
      </section>
      <Seccion titulo="Próximas" vacio="No hay rutas próximas" hay={g.proximas.length > 0}><Proximas rutas={g.proximas} /></Seccion>
      <Seccion titulo="Completadas" nota="Últimos 7 días." vacio="No hay rutas completadas en los últimos 7 días" hay={g.completadas.length > 0}><Completadas rutas={g.completadas} /></Seccion>
    </div>
  );
}
