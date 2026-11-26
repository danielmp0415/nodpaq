import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { ShieldCheck } from "lucide-react";
import { reenviarCodigo, verificarCodigo } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { CampoCodigo } from "../../componentes/CampoCodigo";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import { MarcoDividido } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "./useEnvio";

type Estado = { desafio: string; email: string };

const enmascarar = (email: string) => email.replace(/^(.)[^@]*/, "$1••••••");

function useReenvio(desafio: string) {
  const [bloqueado, setBloqueado] = useState(true); // el código se acaba de enviar
  useEffect(() => {
    if (!bloqueado) return;
    const t = setTimeout(() => setBloqueado(false), 30_000);
    return () => clearTimeout(t);
  }, [bloqueado]);
  const reenviar = async () => {
    setBloqueado(true);
    await reenviarCodigo(desafio).catch(() => setBloqueado(false));
  };
  return { bloqueado, reenviar };
}

function Formulario({ desafio, email }: Estado) {
  const { iniciar } = useSesion();
  const [codigo, setCodigo] = useState("");
  const [recordar, setRecordar] = useState(false);
  const { bloqueado, reenviar } = useReenvio(desafio);
  const { error, cargando, enviar } = useEnvio(async () => {
    const r = await verificarCodigo(desafio, codigo, recordar);
    if (r.dispositivo) localStorage.setItem("dispositivo", r.dispositivo);
    await iniciar(r.token);
  }, () => setCodigo(""));

  return (
    <MarcoDividido>
      <ShieldCheck size={24} strokeWidth={1.5} aria-hidden="true" />
      <h1 className={estilos.titulo}>Verificación en dos pasos</h1>
      <p className={estilos.texto}>Te enviamos un código de 6 dígitos a {enmascarar(email)}. Escríbelo para continuar.</p>
      <form className={estilos.formulario} onSubmit={enviar}>
        <CampoCodigo valor={codigo} alCambiar={setCodigo} />
        <p className={estilos.texto}>El código vence en 10 minutos.</p>
        <label><input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} /> Recordar este dispositivo durante 30 días</label>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando} disabled={codigo.length !== 6}>Verificar</Boton>
      </form>
      <Boton type="button" variante="secundario" disabled={bloqueado} onClick={() => void reenviar()}>Reenviar código</Boton>
      <Link to="/login" className={estilos.secundario}>Volver a iniciar sesión</Link>
    </MarcoDividido>
  );
}

export function CodigoVerificacion() {
  const { usuario } = useSesion();
  const estado = useLocation().state as Estado | null;
  if (usuario) return <Navigate to={panelDeRol(usuario.rol)} replace />;
  if (!estado) return <Navigate to="/login" replace />;
  return <Formulario desafio={estado.desafio} email={estado.email} />;
}
