import { useState } from "react";
import { Mail } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { listarTransportistas, revisarTransportista, type TransportistaDTO } from "../../api/admin";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { diaLocal, fechaLarga } from "../../lib/formato";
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

function Vista({ t }: { t: TransportistaDTO }) {
  return (
    <div className={propios.pagina}>
      <nav className={propios.nota}><Link to="/plataforma/aprobaciones" className={comun.enlace}>Aprobaciones</Link>{` › ${t.razonSocial}`}</nav>
      <header className={propios.cabecera}>
        <div><h1>{t.razonSocial}</h1><p className={propios.nota}>{`Solicitud del ${fechaLarga(diaLocal(t.creadoEn))}. Revisa los datos antes de aprobar.`}</p></div>
        {t.estado === "PENDIENTE" ? <Decision t={t} /> : <p className={propios.nota}>{t.estado === "APROBADO" ? "Cuenta aprobada" : "Cuenta rechazada"}</p>}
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
  return t ? <Vista t={t} /> : <p>Transportista no encontrado</p>;
}
