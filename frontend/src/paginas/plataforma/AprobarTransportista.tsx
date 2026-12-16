import { useState } from "react";
import { Mail } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { listarTransportistas, revisarTransportista, suspenderTransportista, type TransportistaDTO } from "../../api/admin";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { fechaLarga } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";

function Datos({ t }: { t: TransportistaDTO }) {
  const filas: [string, string | number][] = [
    ["Razón social", t.razonSocial], ["RNC", t.rnc], ["Persona de contacto", t.contacto], ["Correo", t.correo],
    ["Provincia", t.provincia], ["Dirección", t.direccion], ["Camiones", t.camiones],
  ];
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Datos de la cuenta</h2>
      <p className={propios.nota}>Lo que escribió al registrarse.</p>
      <dl className={propios.datos}>{filas.map(([r, v]) => <div key={r}><dt>{r}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}

function useDecision(id: number, estado: "APROBADO" | "RECHAZADO", texto: string) {
  const navegar = useNavigate();
  const toast = useToast();
  return useEnvio(async () => {
    await revisarTransportista(id, estado);
    toast(texto);
    void navegar("/plataforma/aprobaciones");
  });
}

function Decision({ t }: { t: TransportistaDTO }) {
  const [confirmar, setConfirmar] = useState(false);
  const aprobar = useDecision(t.id, "APROBADO", "Cuenta aprobada");
  const rechazar = useDecision(t.id, "RECHAZADO", "Cuenta rechazada");
  const ocupado = aprobar.cargando || rechazar.cargando;
  return (
    <>
      <form className={propios.acciones} onSubmit={aprobar.enviar}>
        <Boton type="button" className={propios.peligro} disabled={ocupado} onClick={() => setConfirmar(true)}>Rechazar</Boton>
        <Boton type="submit" disabled={ocupado} cargando={aprobar.cargando}>Aprobar cuenta</Boton>
      </form>
      {aprobar.error && <p role="alert" className={propios.error}>{aprobar.error}</p>}
      <Modal titulo="Rechazar cuenta" abierto={confirmar} alCerrar={() => setConfirmar(false)}>
        <form className={propios.formulario} onSubmit={rechazar.enviar}>
          <p>{`¿Rechazar la cuenta de ${t.razonSocial}? Le pediremos por correo que corrija sus datos.`}</p>
          {rechazar.error && <p role="alert" className={propios.error}>{rechazar.error}</p>}
          <div className={propios.acciones}>
            <Boton type="button" variante="secundario" onClick={() => setConfirmar(false)}>Cancelar</Boton>
            <Boton type="submit" className={propios.peligro} disabled={ocupado} cargando={rechazar.cargando}>Confirmar rechazo</Boton>
          </div>
        </form>
      </Modal>
    </>
  );
}

// Suspender pide confirmación; reactivar no. El backend se niega si tiene rutas sin completar y lo dice.
function Suspension({ t, recargar }: { t: TransportistaDTO; recargar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const toast = useToast();
  const suspendido = t.estado === "SUSPENDIDO";
  const { error, cargando, enviar } = useEnvio(async () => {
    await suspenderTransportista(t.id, !suspendido);
    toast(suspendido ? `${t.razonSocial} fue reactivado` : `${t.razonSocial} quedó suspendido`);
    setConfirmar(false);
    recargar();
  });
  if (suspendido) return <form onSubmit={enviar}><Boton type="submit" cargando={cargando}>Reactivar</Boton>{error && <p role="alert" className={propios.error}>{error}</p>}</form>;
  return (
    <>
      <Boton type="button" className={propios.peligro} onClick={() => setConfirmar(true)}>Suspender</Boton>
      <Modal titulo="Suspender transportista" abierto={confirmar} alCerrar={() => setConfirmar(false)}>
        <form className={propios.formulario} onSubmit={enviar}>
          <p>{`Los camiones de ${t.razonSocial} dejarán de recibir rutas y sus usuarios no podrán entrar hasta que lo reactives. Sus liquidaciones pendientes se le siguen pagando. Le avisaremos por correo.`}</p>
          {error && <p role="alert" className={propios.error}>{error}</p>}
          <div className={propios.acciones}>
            <Boton type="button" variante="secundario" onClick={() => setConfirmar(false)}>Cancelar</Boton>
            <Boton type="submit" className={propios.peligro} cargando={cargando}>Suspender</Boton>
          </div>
        </form>
      </Modal>
    </>
  );
}

const ESTADO: Record<TransportistaDTO["estado"], string> = { PENDIENTE: "", APROBADO: "Cuenta aprobada", RECHAZADO: "Cuenta rechazada", SUSPENDIDO: "Cuenta suspendida" };

function Acciones({ t, recargar }: { t: TransportistaDTO; recargar: () => void }) {
  if (t.estado === "PENDIENTE") return <Decision t={t} />;
  if (t.estado === "RECHAZADO") return <p className={propios.nota}>{ESTADO.RECHAZADO}</p>;
  return <div className={propios.acciones}><p className={propios.nota}>{ESTADO[t.estado]}</p><Suspension t={t} recargar={recargar} /></div>;
}

function Vista({ t, recargar }: { t: TransportistaDTO; recargar: () => void }) {
  return (
    <div className={propios.pagina}>
      <nav className={propios.nota}><Link to="/plataforma/aprobaciones" className={comun.enlace}>Transportistas</Link>{` › ${t.razonSocial}`}</nav>
      <header className={propios.cabecera}>
        <div><h1>{t.razonSocial}</h1><p className={propios.nota}>{`Solicitud del ${fechaLarga(t.creadoEn)}. Revisa los datos antes de aprobar.`}</p></div>
        <Acciones t={t} recargar={recargar} />
      </header>
      <Datos t={t} />
      <p className={propios.aviso}><Mail size={16} strokeWidth={1.5} aria-hidden="true" />{`Al aprobar, enviamos un correo de bienvenida a ${t.correo}. Si rechazas, le pedimos por correo que corrija los datos.`}</p>
    </div>
  );
}

// A3: sin endpoint de detalle se toma la fila de la lista; sin tabla de camiones (el backend no la da al admin).
export function AprobarTransportista() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => listarTransportistas(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const t = datos.find((x) => x.id === id);
  return t ? <Vista t={t} recargar={recargar} /> : <p>Transportista no encontrado</p>;
}
