import { useState, type ChangeEvent } from "react";
import { ErrorApi } from "../api/cliente";
import { actualizarPerfil, cambiarDosPasos, cambiarPassword, obtenerPerfil, type CambiosPerfil } from "../api/perfil";
import { ActividadCuenta } from "./ActividadCuenta";
import type { PerfilDTO, Rol } from "../api/tipos";
import { Boton } from "../componentes/Boton";
import { Campo } from "../componentes/Campo";
import { Modal } from "../componentes/Modal";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { validarPassword } from "../lib/password";
import { useDatos } from "../lib/useDatos";
import { useSesion } from "../sesion/sesion";
import { MedidorClave } from "../componentes/MedidorClave";
import { CuentaBancaria } from "./CuentaBancaria";
import { ErrorAlCargar } from "./Errores";
import { MetodosPago } from "./MetodosPago";
import { LogoOrganizacion } from "./LogoOrganizacion";
import { useEnvio } from "../lib/useEnvio";
import { useValores } from "../lib/useValores";
import estilos from "./Perfil.module.css";
import { Cargando } from "../componentes/Cargando";

type Valores = Record<string, string>;
type CampoOrg = [clave: "contacto" | "correo" | "provincia" | "direccion", etiqueta: string];

const CONTACTO: CampoOrg[] = [["contacto", "Persona de contacto"], ["correo", "Correo de contacto"]];
// Lo que cada admin puede editar de su organización (según el backend); los demás roles no editan.
const EDITABLES: Partial<Record<Rol, CampoOrg[]>> = {
  ADMIN_CLIENTE: CONTACTO,
  ADMIN_TRANSPORTISTA: [...CONTACTO, ["provincia", "Provincia"], ["direccion", "Dirección"]],
};

const lleno = (v: string | undefined) => v?.trim() || undefined;

function aCambios(v: Valores, editables: CampoOrg[] | undefined): CambiosPerfil {
  const organizacion = editables && Object.fromEntries(editables.map(([k]) => [k, lleno(v[k])]));
  return { nombre: v.nombre.trim(), telefono: lleno(v.telefono), ...(organizacion && { organizacion }) };
}

function SoloLectura({ perfil }: { perfil: PerfilDTO }) {
  const { organizacion: org, sucursal, conductor } = perfil;
  const filas: [string, string | undefined][] = [
    ["Organización", org?.nombre], ["Sucursal", sucursal?.nombre], ["Cédula", conductor?.cedula], ["Licencia", conductor?.licencia],
  ];
  return (
    <dl className={estilos.datos}>
      {filas.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

type PropsOrg = { perfil: PerfilDTO; editables: CampoOrg[]; enlazar: (k: string) => object };

function Organizacion({ perfil: { organizacion: org }, editables, enlazar }: PropsOrg) {
  if (!org) return null;
  const transportista = org.tipo === "TRANSPORTISTA";
  return (
    <>
      <h2>{transportista ? "Datos del transportista" : "Datos de la empresa"}</h2>
      <div className={estilos.rejilla}>
        <Campo etiqueta="Razón social" value={org.nombre} readOnly />
        <Campo etiqueta={transportista ? "Documento (RNC)" : "RNC"} value={org.rnc} readOnly />
        {transportista && <Campo etiqueta="Estado" value={org.estado} readOnly />}
        {editables.map(([k, etiqueta]) => <Campo key={k} etiqueta={etiqueta} {...enlazar(k)} />)}
      </div>
    </>
  );
}

function DatosCuenta({ perfil }: { perfil: PerfilDTO }) {
  const { renombrar } = useSesion();
  const toast = useToast();
  const editables = EDITABLES[perfil.rol];
  const org = Object.fromEntries((editables ?? []).map(([k]) => [k, perfil.organizacion?.[k] ?? ""]));
  const { valores, enlazar } = useValores<Valores>({ nombre: perfil.nombre, telefono: perfil.telefono ?? "", ...org });
  const { error, cargando, enviar } = useEnvio(async () => {
    const nuevo = await actualizarPerfil(aCambios(valores, editables));
    renombrar(nuevo.nombre);
    toast("Cambios guardados");
  });
  return (
    <Tarjeta className={estilos.seccion}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <h2>Datos personales</h2>
        <div className={estilos.rejilla}>
          <Campo etiqueta="Nombre" autoComplete="name" {...enlazar("nombre")} />
          <Campo etiqueta="Teléfono" type="tel" autoComplete="tel" {...enlazar("telefono")} />
          <Campo etiqueta="Correo de la cuenta" value={perfil.email} readOnly />
        </div>
        {editables ? <Organizacion perfil={perfil} editables={editables} enlazar={enlazar} /> : <SoloLectura perfil={perfil} />}
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}><Boton type="submit" cargando={cargando}>Guardar cambios</Boton></div>
      </form>
    </Tarjeta>
  );
}

// 401 aquí es la contraseña actual errónea: se muestra junto al campo y la sesión sigue.
async function intentarCambio(actual: string, nueva: string, marcar: (error: string) => void): Promise<boolean> {
  try {
    await cambiarPassword(actual, nueva);
    return true;
  } catch (e) {
    if (!(e instanceof ErrorApi && e.status === 401)) throw e;
    marcar(e.message);
    return false;
  }
}

const SIN_CLAVES = { actual: "", nueva: "", confirmar: "" };

// La clave actual, el nombre y la organización cuentan como fáciles de adivinar.
function NuevaClave({ campo, actual }: { campo: { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void }; actual: string }) {
  const { usuario } = useSesion();
  return (
    <div className={estilos.clave}>
      <Campo etiqueta="Nueva contraseña" type="password" autoComplete="new-password" {...campo} />
      <MedidorClave clave={campo.value} datos={[usuario?.nombre, usuario?.organizacion ?? undefined, actual]} />
    </div>
  );
}

function CambiarPassword() {
  const toast = useToast();
  const { valores: v, setValores, enlazar } = useValores(SIN_CLAVES);
  const [errorActual, setErrorActual] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    setErrorActual("");
    validarPassword(v.nueva, v.confirmar);
    if (!(await intentarCambio(v.actual, v.nueva, setErrorActual))) return;
    setValores(SIN_CLAVES);
    toast("Contraseña actualizada");
  });
  return (
    <Tarjeta className={estilos.seccion}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <h2>Contraseña</h2>
        <p className={estilos.texto}>Al cambiarla se cierran las demás sesiones.</p>
        <Campo etiqueta="Contraseña actual" type="password" autoComplete="current-password" error={errorActual || undefined} {...enlazar("actual")} />
        <div className={estilos.rejilla}>
          <NuevaClave campo={enlazar("nueva")} actual={v.actual} />
          <Campo etiqueta="Confirmar nueva contraseña" type="password" autoComplete="new-password" {...enlazar("confirmar")} />
        </div>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}><Boton type="submit" cargando={cargando}>Actualizar contraseña</Boton></div>
      </form>
    </Tarjeta>
  );
}

type PropsModal = { activar: boolean; email: string; cerrar: (cambiado: boolean) => void };

function ModalDosPasos({ activar, email, cerrar }: PropsModal) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    await cambiarDosPasos(activar, password);
    toast("Cambios guardados");
    cerrar(true);
  });
  const accion = activar ? "Activar" : "Desactivar";
  return (
    <Modal titulo={`${accion} verificación en dos pasos`} abierto alCerrar={() => cerrar(false)}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <p className={estilos.texto}>
          {activar ? `Al iniciar sesión te enviaremos un código a ${email}` : "Los dispositivos recordados tendrán que volver a pedir el código"}
        </p>
        <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error || undefined} />
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={() => cerrar(false)}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>{accion}</Boton>
        </div>
      </form>
    </Modal>
  );
}

function DosPasos({ perfil }: { perfil: PerfilDTO }) {
  const [activo, setActivo] = useState(perfil.dosPasosActivo);
  const [abierto, setAbierto] = useState(false);
  const cerrar = (cambiado: boolean) => {
    if (cambiado) setActivo((a) => !a);
    setAbierto(false);
  };
  return (
    <Tarjeta className={`${estilos.seccion} ${estilos.dosPasos}`}>
      <div>
        <h2>Verificación en dos pasos</h2>
        <p className={estilos.texto}>{`Código por correo a ${perfil.email} al iniciar sesión en un dispositivo nuevo.`}</p>
      </div>
      <button type="button" role="switch" aria-checked={activo} aria-label="Verificación en dos pasos" className={estilos.interruptor} onClick={() => setAbierto(true)} />
      {abierto && <ModalDosPasos activar={!activo} email={perfil.email} cerrar={cerrar} />}
    </Tarjeta>
  );
}

// Una sola página para los cinco roles (/{prefijo}/perfil).
export function Perfil() {
  const { datos, error, recargar } = useDatos(obtenerPerfil, []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  return (
    <div className={estilos.pagina}>
      <header>
        <h1>Perfil</h1>
        <p className={estilos.texto}>Tus datos, tu organización, tus pagos y la seguridad de tu cuenta.</p>
      </header>
      <DatosCuenta perfil={datos} />
      {datos.rol === "ADMIN_CLIENTE" && datos.organizacion && <LogoOrganizacion nombre={datos.organizacion.nombre} tieneLogo={!!datos.organizacion.logo} />}
      {datos.rol === "ADMIN_CLIENTE" && <MetodosPago />}
      {datos.rol === "ADMIN_TRANSPORTISTA" && <CuentaBancaria cuenta={datos.organizacion?.cuentaBancaria ?? null} />}
      <CambiarPassword />
      <DosPasos perfil={datos} />
      <ActividadCuenta />
    </div>
  );
}
