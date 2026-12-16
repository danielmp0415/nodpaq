import { useState } from "react";
import { Link, useParams } from "react-router";
import { activarUsuarioDeEmpresa, cambiarEstadoEmpresa, listarEmpresas, usuariosDeEmpresa, type EmpresaDTO, type UsuarioEmpresaDTO } from "../../api/admin";
import { Boton } from "../../componentes/Boton";
import { Confirmar } from "../../componentes/Confirmar";
import { estadoUsuario, Insignia } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { fechaLarga } from "../../lib/formato";
import { useCambioConAviso } from "../../lib/useCambioConAviso";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "./Plataforma.module.css";

type Props = { e: EmpresaDTO; recargar: () => void };

function Datos({ e }: { e: EmpresaDTO }) {
  const filas: [string, string | number][] = [
    ["Razón social", e.nombre], ["Nombre comercial", e.nombreComercial ?? "—"], ["RNC", e.rnc], ["Persona de contacto", e.contacto ?? "—"],
    ["Correo", e.correo ?? "—"], ["Sucursales", e.sucursales], ["Registro", fechaLarga(e.creadoEn)],
  ];
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Datos de la empresa</h2>
      <dl className={propios.datos}>{filas.map(([r, v]) => <div key={r}><dt>{r}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}

// Suspender y reactivar piden confirmación; reactivar devuelve a cada usuario a como estaba.
const textosEstado = (e: EmpresaDTO) => (e.estado === "SUSPENDIDA"
  ? { titulo: "Reactivar empresa", texto: `Los usuarios de ${e.nombre} vuelven a poder entrar, cada uno como estaba antes de suspenderla; los bloqueados siguen bloqueados.`, boton: "Reactivar", peligro: false }
  : { titulo: "Suspender empresa", texto: `Ningún usuario de ${e.nombre} podrá entrar hasta que la reactives; quienes estén dentro salen al instante. Sus pedidos en curso siguen.`, boton: "Suspender", peligro: true });

function CambiarEstado({ e, recargar }: Props) {
  const [confirmar, setConfirmar] = useState(false);
  const toast = useToast();
  const suspendida = e.estado === "SUSPENDIDA";
  const t = textosEstado(e);
  const estilo = t.peligro ? propios.peligro : undefined;
  const { error, cargando, enviar } = useEnvio(async () => {
    await cambiarEstadoEmpresa(e.id, suspendida ? "ACTIVO" : "SUSPENDIDA");
    toast(suspendida ? `${e.nombre} vuelve a tener acceso` : `${e.nombre} quedó suspendida`);
    setConfirmar(false);
    recargar();
  });
  return (
    <>
      <Boton type="button" className={estilo} onClick={() => setConfirmar(true)}>{t.titulo}</Boton>
      <Modal titulo={t.titulo} abierto={confirmar} alCerrar={() => setConfirmar(false)}>
        <form className={propios.formulario} onSubmit={enviar}>
          <p>{t.texto}</p>
          {error && <p role="alert" className={propios.error}>{error}</p>}
          <div className={propios.acciones}>
            <Boton type="button" variante="secundario" onClick={() => setConfirmar(false)}>Cancelar</Boton>
            <Boton type="submit" className={estilo} cargando={cargando}>{t.boton}</Boton>
          </div>
        </form>
      </Modal>
    </>
  );
}

// Bloquear y desbloquear piden confirmación; activar a uno que solo desactivó su empresa, no.
const textosConfirmar = (u: UsuarioEmpresaDTO) => (u.activo
  ? { titulo: "Bloquear usuario", texto: `${u.nombre} no podrá entrar y su empresa no podrá reactivarlo; solo tú puedes desbloquearlo.`, boton: "Bloquear" }
  : { titulo: "Desbloquear usuario", texto: `${u.nombre} está bloqueado. Si lo activas podrá volver a entrar y su empresa podrá gestionarlo de nuevo.`, boton: "Activar" });

function FilaUsuario({ u, empresaId, recargar }: { u: UsuarioEmpresaDTO; empresaId: number; recargar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const aplicar = useCambioConAviso(recargar);
  const estado = u.bloqueado ? { tono: "peligro" as const, texto: "BLOQUEADO" } : estadoUsuario(u.activo);
  const cambiar = () => aplicar(activarUsuarioDeEmpresa(empresaId, u.id, !u.activo), u.activo ? `${u.nombre} quedó bloqueado; su empresa no puede reactivarlo` : `${u.nombre} puede volver a entrar`);
  return (
    <tr>
      <td><strong>{u.nombre}</strong></td>
      <td>{u.email}</td>
      <td>{u.rol === "ADMIN_CLIENTE" ? "Administrador" : `Sucursal ${u.sucursal ?? ""}`.trim()}</td>
      <td><Insignia tono={estado.tono} texto={estado.texto} /></td>
      <td className={comun.derecha}>
        <Boton type="button" variante="secundario" onClick={u.activo || u.bloqueado ? () => setConfirmar(true) : cambiar}>{u.activo ? "Bloquear" : "Activar"}</Boton>
        {confirmar && <Confirmar textos={textosConfirmar(u)} alConfirmar={cambiar} alCerrar={() => setConfirmar(false)} />}
      </td>
    </tr>
  );
}

function Usuarios({ e, usuarios, recargar }: Props & { usuarios: UsuarioEmpresaDTO[] }) {
  return (
    <section className={`${comun.tarjeta} ${propios.tarjeta}`}>
      <h2>Usuarios</h2>
      <table className={comun.tabla} aria-label="Usuarios de la empresa">
        <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{usuarios.map((u) => <FilaUsuario key={u.id} u={u} empresaId={e.id} recargar={recargar} />)}</tbody>
      </table>
    </section>
  );
}

// Sin endpoint de detalle se toma la fila de la lista (como Aprobaciones).
export function DetalleEmpresa() {
  const id = Number(useParams().id);
  const { datos, error, recargar } = useDatos(() => Promise.all([listarEmpresas(), usuariosDeEmpresa(id)]), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const [empresas, usuarios] = datos;
  const e = empresas.find((x) => x.id === id);
  if (!e) return <p>Empresa no encontrada</p>;
  return (
    <div className={propios.pagina}>
      <nav className={propios.nota}><Link to="/plataforma/empresas" className={comun.enlace}>Empresas</Link>{` › ${e.nombre}`}</nav>
      <header className={propios.cabecera}>
        <div><h1>{e.nombre}</h1>{e.estado === "SUSPENDIDA" && <Insignia tono="peligro" texto="SUSPENDIDA" />}</div>
        <CambiarEstado e={e} recargar={recargar} />
      </header>
      <Datos e={e} />
      <Usuarios e={e} usuarios={usuarios} recargar={recargar} />
    </div>
  );
}
