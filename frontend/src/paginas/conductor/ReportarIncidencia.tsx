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
import { tipoParada, hoy } from "./RutaDeHoy";
import estilos from "./Formulario.module.css";

type Tipo = { id: number; nombre: string };
type Valores = { tipoId: number; orden: number; detalle: string; reasignar: boolean };

// Sin permiso, sin soporte o sin señal la incidencia se envía igual, sin ubicación.
const ubicacion = () =>
  new Promise<{ lat?: number; lng?: number }>((resolver) => {
    if (!navigator.geolocation) return resolver({});
    navigator.geolocation.getCurrentPosition((p) => resolver({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolver({}), { timeout: 5000 });
  });

async function reportar(pendientes: ParadaRutaDTO[], v: Valores) {
  const detalle = v.detalle.trim();
  if (!detalle) throw new Error("Describe qué pasó");
  const parada = pendientes.find((p) => p.orden === v.orden);
  if (!parada) throw new Error("Elige la parada afectada");
  await reportarIncidencia({ pedidoId: parada.pedidoId, tipoId: v.tipoId, detalle, requiereReasignacion: v.reasignar, ...(await ubicacion()) });
}

function Campos({ v, cambiar, tipos, pendientes }: { v: Valores; cambiar: (c: Partial<Valores>) => void; tipos: Tipo[]; pendientes: ParadaRutaDTO[] }) {
  return (
    <>
      <div className={estilos.grupo}>
        <label htmlFor="tipo">Qué pasó</label>
        <select id="tipo" value={v.tipoId} onChange={(e) => cambiar({ tipoId: Number(e.target.value) })}>
          {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
      </div>
      <div className={estilos.grupo}>
        <label htmlFor="parada">Parada afectada</label>
        <select id="parada" value={v.orden} onChange={(e) => cambiar({ orden: Number(e.target.value) })}>
          {pendientes.map((p) => <option key={p.orden} value={p.orden}>{`${p.orden} · ${tipoParada(p)} · ${p.contacto.empresa}`}</option>)}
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

function Formulario({ tipos, pendientes }: { tipos: Tipo[]; pendientes: ParadaRutaDTO[] }) {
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
      <Campos v={v} cambiar={(c) => setV((a) => ({ ...a, ...c }))} tipos={tipos} pendientes={pendientes} />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando}>Enviar reporte</Boton>
      </div>
    </form>
  );
}

const DESPUES = "El reporte llega a la plataforma y a tu empresa transportista al instante. Si pides pasar la carga a otro camión, la plataforma te contacta con las instrucciones. Los clientes afectados reciben un aviso por correo.";

// 13d: reporta un problema de la ruta; la parada actual viene elegida.
export function ReportarIncidencia() {
  const { rutaId } = useParams();
  const { datos, error, recargar } = useDatos(() => Promise.all([listarRutas(hoy()), listarTiposIncidencia()]), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const ruta = datos[0].find((r) => String(r.id) === rutaId);
  if (!ruta) return <p>Ruta no encontrada</p>;
  const actual = paradaActual(ruta.paradas);
  const pendientes = ruta.paradas.filter((p) => !p.completadaEn);
  const primera = actual === null ? undefined : ruta.paradas[actual];
  return (
    <div className={estilos.pagina}>
      <header><h1>Reportar incidencia</h1><p>Cuéntanos qué pasó en la ruta para avisar a quien corresponda.</p></header>
      <div className={estilos.columnas}>
        <Formulario key={primera?.orden} tipos={datos[1]} pendientes={pendientes} />
        <aside className={estilos.resumen}><h2>Qué pasa después</h2><p className={estilos.nota}>{DESPUES}</p></aside>
      </div>
    </div>
  );
}
