import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { ShieldCheck } from "lucide-react";
import { reenviarCodigo, verificarCodigo } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { CampoCodigo } from "../../componentes/CampoCodigo";
import { useToast } from "../../componentes/Toast";
import { mensajeDeError } from "../../api/cliente";
import { panelDeRol, useSesion, type Desafio } from "../../sesion/sesion";
import { MarcoDividido } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "../../lib/useEnvio";

// Quien entra con su nombre de usuario no ha escrito el correo.
const enmascarar = (email: string) => (email.includes("@") ? email.replace(/^(.)[^@]*/, "$1••••••") : "tu correo");

function useReenvio(desafio: string) {
  const toast = useToast();
  const [bloqueado, setBloqueado] = useState(true); // el código se acaba de enviar
  useEffect(() => {
    if (!bloqueado) return;
    const t = setTimeout(() => setBloqueado(false), 30_000);
    return () => clearTimeout(t);
  }, [bloqueado]);
  const reenviar = async () => {
    setBloqueado(true);
    await reenviarCodigo(desafio).then(
      () => toast("Te enviamos un código nuevo"),
      (e: unknown) => {
        setBloqueado(false);
        toast(mensajeDeError(e));
      },
    );
  };
  return { bloqueado, reenviar };
}

function Formulario({ desafio, email }: Desafio) {
  const { iniciar } = useSesion();
  const [codigo, setCodigo] = useState("");
  const [recordar, setRecordar] = useState(false);
  const { bloqueado, reenviar } = useReenvio(desafio);
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!/^\d{6}$/.test(codigo)) return; // un hueco del CampoCodigo no es un código completo
    const r = await verificarCodigo(desafio, codigo, recordar);
    if (r.dispositivo) localStorage.setItem("dispositivo", r.dispositivo);
    await iniciar(r.token);
  }, () => setCodigo(""));

  return (
    <MarcoDividido>
      <span className={estilos.icono}><ShieldCheck size={24} strokeWidth={1.5} aria-hidden="true" /></span>
      <h1 className={estilos.titulo}>Verificación en dos pasos</h1>
      <p className={estilos.descripcion}>Te enviamos un código de 6 dígitos a {enmascarar(email)}. Escríbelo para continuar.</p>
      <form className={estilos.formulario} onSubmit={enviar}>
        <CampoCodigo valor={codigo} alCambiar={setCodigo} />
        <p className={estilos.texto}>El código vence en 10 minutos.</p>
        <label className={estilos.casilla}><input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />Recordar este dispositivo durante 30 días</label>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando} disabled={!/^\d{6}$/.test(codigo)}>Verificar</Boton>
      </form>
      <button type="button" className={estilos.accion} disabled={bloqueado} onClick={() => void reenviar()}>Reenviar código</button>
      <Link to="/login" className={estilos.secundario}>Volver a iniciar sesión</Link>
    </MarcoDividido>
  );
}

export function CodigoVerificacion() {
  const { usuario, desafio: estado } = useSesion();
  if (usuario) return <Navigate to={panelDeRol(usuario.rol)} replace />;
  if (!estado) return <Navigate to="/login" replace />;
  return <Formulario desafio={estado.desafio} email={estado.email} />;
}
