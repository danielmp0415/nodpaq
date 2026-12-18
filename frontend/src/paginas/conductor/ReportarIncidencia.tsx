import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { listarRutas, type ParadaRutaDTO } from "../../api/rutas";
import { listarTiposIncidencia, reportarIncidencia } from "../../api/incidencias";
import { Boton } from "../../componentes/Boton";
import { useToast } from "../../componentes/Toast";
import { paradaActual } from "../../lib/paradaActual";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import { tipoParada } from "./RutaDeHoy";
import estilos from "./Formulario.module.css";
import { Cargando } from "../../componentes/Cargando";

type Tipo = { id: number; nombre: string };
type Valores = { tipoId: number; orden: number; detalle: string; reasignar: boolean };

// Sin permiso, sin soporte o sin respuesta en 5 s la incidencia se envía igual, sin ubicación
// (el `timeout` de getCurrentPosition no cuenta el tiempo con el aviso de permiso abierto).
const ubicacion = () =>
  new Promise<{ lat?: number; lng?: number }>((resolver) => {
    const plazo = setTimeout(() => resolver({}), 5000);
    const fin = (u: { lat?: number; lng?: number }) => { clearTimeout(plazo); resolver(u); };
    if (!navigator.geolocation) return fin({});
    navigator.geolocation.getCurrentPosition((p) => fin({ lat: p.coords.latitude, lng: p.coords.longitude }), () => fin({}));
  });

async function reportar(pendientes: ParadaRutaDTO[], v: Valores) {
  const detalle = v.detalle.trim();
  if (!detalle) throw new Error("Describe qué pasó");
  const parada = pendientes.find((p) => p.orden === v.orden);
  if (!parada) throw new Error("Elige la parada afectada");
  await reportarIncidencia({ pedidoId: parada.pedidoId, tipoId: v.tipoId, detalle, requiereReasignacion: v.reasignar, ...(await ubicacion()) });
}

type PropsCampos = { v: Valores; cambiar: (c: Partial<Valores>) => void; tipos: Tipo[]; pendientes: ParadaRutaDTO[]; todas: ParadaRutaDTO[] };

function Campos({ v, cambiar, tipos, pendientes, todas }: PropsCampos) {
  return (
    <>
      <fieldset className={estilos.opciones}>
        <legend>Qué pasó</legend>
        {tipos.map((t) => (
          <label key={t.id}>
            <input type="radio" name="tipo" checked={v.tipoId === t.id} onChange={() => cambiar({ tipoId: t.id })} />
            {t.nombre}
          </label>
        ))}
      </fieldset>
      <div className={estilos.grupo}>
        <label htmlFor="parada">Parada afectada</label>
        <select id="parada" value={v.orden} onChange={(e) => cambiar({ orden: Number(e.target.value) })}>
          {pendientes.map((p) => <option key={p.orden} value={p.orden}>{`${todas.indexOf(p) + 1} · ${tipoParada(p)} · ${p.contacto.empresa}`}</option>)}
        </select>
      </div>
      <div className={estilos.grupo}>
        <label htmlFor="detalle">Detalle</label>
        <textarea id="detalle" value={v.detalle} maxLength={500} rows={4} onChange={(e) => cambiar({ detalle: e.target.value })} />
      </div>
      <label className={estilos.casilla}>
        <input type="checkbox" checked={v.reasignar} onChange={(e) => cambiar({ reasignar: e.target.checked })} />
        Necesito que pasen la carga a otro camión
      </label>
    </>
  );
}

function Formulario({ tipos, pendientes, todas }: { tipos: Tipo[]; pendientes: ParadaRutaDTO[]; todas: ParadaRutaDTO[] }) {
  const navegar = useNavigate();
  const toast = useToast();
  const [v, setV] = useState<Valores>({ tipoId: tipos[0]?.id ?? 0, orden: pendientes[0]?.orden ?? 0, detalle: "", reasignar: false });
  const { error, cargando, enviar } = useEnvio(async () => {
    await reportar(pendientes, v);
    toast("Reporte enviado");
    void navegar("/conductor");
  });
  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Campos v={v} cambiar={(c) => setV((a) => ({ ...a, ...c }))} tipos={tipos} pendientes={pendientes} todas={todas} />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando}>Enviar reporte</Boton>
      </div>
    </form>
  );
}

const PASOS = [
  "El administrador recibe tu reporte al momento.",
  "Los clientes afectados reciben un correo con la nueva hora estimada.",
  "Si la plataforma pasa la ruta a otro camión, te avisamos por correo y en la campana.",
];

// 13d: reporta un problema de la ruta; la parada actual viene elegida.
export function ReportarIncidencia() {
  const { rutaId } = useParams();
  const { datos, error, recargar } = useDatos(() => Promise.all([listarRutas(), listarTiposIncidencia()]), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const ruta = datos[0].find((r) => String(r.id) === rutaId);
  if (!ruta) return <p>Ruta no encontrada</p>;
  const actual = paradaActual(ruta.paradas);
  const pendientes = ruta.paradas.filter((p) => !p.completadaEn);
  const primera = actual === null ? undefined : ruta.paradas[actual];
  return (
    <div className={estilos.pagina}>
      <header><h1>Reportar incidencia</h1><p>Cuéntanos qué pasó. Avisamos por correo al administrador y a los clientes afectados.</p></header>
      <div className={estilos.columnas}>
        <Formulario key={primera?.orden} tipos={datos[1]} pendientes={pendientes} todas={ruta.paradas} />
        <aside className={estilos.resumen}><h2>Qué pasa después</h2><ol className={estilos.pasos}>{PASOS.map((t) => <li key={t}>{t}</li>)}</ol></aside>
      </div>
    </div>
  );
}
