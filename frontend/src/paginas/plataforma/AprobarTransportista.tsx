import { useState } from "react";
import { Mail } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { activarUsuarioDeTransportista, camionesDeTransportista, listarTransportistas, revisarTransportista, suspenderTransportista, usuariosDeTransportista, type TransportistaDTO, type UsuarioTransportistaDTO } from "../../api/admin";
import { Boton } from "../../componentes/Boton";
import { Insignia, type Tono } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { fechaLarga } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import type { Camion } from "../../api/tipos";
import { ErrorAlCargar } from "../Errores";
import flota from "../transportista/Flota.module.css";
import { TarjetaCamion } from "../transportista/Flota";
import comun from "../empresa/Pedidos.module.css";
import { FilaUsuario } from "./FilaUsuario";
import propios from "./Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";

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

const ESTADO: Record<Exclude<TransportistaDTO["estado"], "PENDIENTE">, { tono: Tono; texto: string }> = {
  APROBADO: { tono: "exito", texto: "APROBADO" }, RECHAZADO: { tono: "neutro", texto: "RECHAZADO" }, SUSPENDIDO: { tono: "peligro", texto: "SUSPENDIDO" },
};

function Acciones({ t, recargar }: { t: TransportistaDTO; recargar: () => void }) {
  if (t.estado === "PENDIENTE") return <Decision t={t} />;
  return t.estado === "RECHAZADO" ? null : <Suspension t={t} recargar={recargar} />;
}

const ROL: Record<UsuarioTransportistaDTO["rol"], string> = { ADMIN_TRANSPORTISTA: "Administrador", CONDUCTOR: "Conductor" };

function Usuarios({ t, usuarios, recargar }: Omit<Vistas, "camiones">) {
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Usuarios</h2>
      <table className={comun.tabla} aria-label="Usuarios del transportista">
        <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{usuarios.map((u) => (
          <FilaUsuario key={u.id} u={u} rol={ROL[u.rol]} accion={{ dueno: "transportista", cambiar: (activo) => activarUsuarioDeTransportista(t.id, u.id, activo), recargar }} />
        ))}</tbody>
      </table>
    </section>
  );
}

function Camiones({ camiones }: { camiones: Camion[] }) {
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Camiones</h2>
      {camiones.length === 0 ? <p className={propios.nota}>Todavía no ha registrado camiones.</p> : (
        <div className={flota.rejilla}>{camiones.map((c) => <TarjetaCamion key={c.placa} camion={c} />)}</div>
      )}
    </section>
  );
}

type Vistas = { t: TransportistaDTO; usuarios: UsuarioTransportistaDTO[]; camiones: Camion[]; recargar: () => void };

function Vista({ t, usuarios, camiones, recargar }: Vistas) {
  const pendiente = t.estado === "PENDIENTE";
  return (
    <div className={propios.pagina}>
      <nav className={propios.nota}><Link to="/plataforma/aprobaciones" className={comun.enlace}>Transportistas</Link>{` › ${t.razonSocial}`}</nav>
      <header className={propios.cabecera}>
        <div>
          <h1>{t.razonSocial}</h1>
          {t.estado !== "PENDIENTE" && <Insignia {...ESTADO[t.estado]} />}
          <p className={propios.nota}>{pendiente ? `Solicitud del ${fechaLarga(t.creadoEn)}. Revisa los datos antes de aprobar.` : `Registrado el ${fechaLarga(t.creadoEn)}.`}</p>
        </div>
        <Acciones t={t} recargar={recargar} />
      </header>
      <Datos t={t} />
      <Usuarios t={t} usuarios={usuarios} recargar={recargar} />
      <Camiones camiones={camiones} />
      {pendiente && <p className={propios.aviso}><Mail size={16} strokeWidth={1.5} aria-hidden="true" />{`Al aprobar, enviamos un correo de bienvenida a ${t.correo}. Si rechazas, le pedimos por correo que corrija los datos.`}</p>}
    </div>
  );
}

// A3: sin endpoint de detalle se toma la fila de la lista.
export function AprobarTransportista() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => Promise.all([listarTransportistas(), usuariosDeTransportista(id), camionesDeTransportista(id)]), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const [lista, usuarios, camiones] = datos;
  const t = lista.find((x) => x.id === id);
  return t ? <Vista t={t} usuarios={usuarios} camiones={camiones} recargar={recargar} /> : <p>Transportista no encontrado</p>;
}
