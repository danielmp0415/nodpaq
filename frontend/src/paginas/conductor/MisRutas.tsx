import type { ReactElement } from "react";
import { Link } from "react-router";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import { estadoRuta, Insignia } from "../../componentes/Insignia";
import { codigoRuta, diaLocal, fechaCorta, hora, km } from "../../lib/formato";
import { paradaActual } from "../../lib/paradaActual";
import { nombreCorto } from "../../lib/texto";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { hoy } from "./RutaDeHoy";
import estilos from "./RutaDeHoy.module.css";

const DIA_MS = 864e5;

function Hoy({ r }: { r: RutaDTO }) {
  const i = paradaActual(r.paradas);
  const proxima = i === null ? "" : ` · próxima: ${nombreCorto(r.paradas[i]?.direccion ?? "")}`;
  const { hechas, total } = r.progreso;
  return (
    <div className={estilos.fila}>
      <div><strong>{codigoRuta(r.id)}</strong><span>{`${hechas} de ${total} paradas hechas${proxima}`}</span></div>
      <Insignia {...estadoRuta(r)} />
      <progress className={estilos.progreso} max={total} value={hechas} aria-label="Progreso de la ruta" />
      <div className={estilos.botones}>
        <Link className={estilos.principal} to="/conductor">Continuar ruta</Link>
        <Link className={estilos.secundaria} to="/conductor">Ver paradas</Link>
      </div>
    </div>
  );
}

function Proxima({ r }: { r: RutaDTO }) {
  const primera = r.paradas[0]?.direccion ?? "";
  const ultima = r.paradas[r.paradas.length - 1]?.direccion ?? "";
  return (
    <div className={estilos.fila}>
      <div><strong>{`${fechaCorta(r.fechaRecogida)} · ${hora(r.horaSalida)}`}</strong><span>{r.placa}</span></div>
      <span>{`${nombreCorto(primera)} – ${nombreCorto(ultima)}`}</span>
      <span>{`${r.paradas.length} paradas · ${km(r.distanciaTotalKm)}`}</span>
    </div>
  );
}

function Completada({ r }: { r: RutaDTO }) {
  const entregas = r.paradas.filter((p) => p.tipo === "ENTREGA");
  return (
    <div className={estilos.fila}>
      <div><strong>{codigoRuta(r.id)}</strong><span>{fechaCorta(r.fechaRecogida)}</span></div>
      <span>{`${entregas.filter((p) => p.completadaEn).length} de ${entregas.length} entregas`}</span>
      <Insignia {...estadoRuta(r)} />
    </div>
  );
}

type Grupo = { titulo: string; rutas: RutaDTO[]; vacio: string; fila: (r: RutaDTO) => ReactElement };

function Seccion({ titulo, rutas, vacio, fila }: Grupo) {
  return (
    <section aria-label={titulo} className={estilos.seccion}>
      <h2>{titulo}</h2>
      {rutas.length === 0 ? <p className={estilos.aviso}>{vacio}</p> : rutas.map((r) => <div key={r.id}>{fila(r)}</div>)}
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
      <header className={estilos.encabezado}><div><h1>Mis rutas</h1><p>Tu ruta de hoy, las próximas y las completadas esta semana.</p></div></header>
      <Seccion titulo="Ruta de hoy" rutas={g.hoy} vacio="No tienes rutas para hoy" fila={(r) => <Hoy r={r} />} />
      <Seccion titulo="Próximas" rutas={g.proximas} vacio="No hay rutas próximas" fila={(r) => <Proxima r={r} />} />
      <Seccion titulo="Completadas" rutas={g.completadas} vacio="No hay rutas completadas en los últimos 7 días" fila={(r) => <Completada r={r} />} />
    </div>
  );
}
