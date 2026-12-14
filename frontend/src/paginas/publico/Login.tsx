import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { login } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import { MarcoDividido, useMostrarClave } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "../../lib/useEnvio";

export function Login() {
  const { usuario, iniciar, aviso, guardarDesafio } = useSesion();
  const navegar = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const clave = useMostrarClave();
  const { error, cargando, enviar } = useEnvio(async () => {
    const r = await login(email, password);
    if (!("requiereCodigo" in r)) return iniciar(r.token);
    guardarDesafio({ desafio: r.desafio, email });
    void navegar("/login/codigo");
  });

  if (usuario) return <Navigate to={panelDeRol(usuario.rol)} replace />;

  return (
    <MarcoDividido>
      {aviso && <p role="alert" className={estilos.aviso}>{aviso}</p>}
      <h1 className={estilos.titulo}>Iniciar sesión</h1>
      <form className={estilos.formulario} onSubmit={enviar}>
        <Campo etiqueta="Correo o usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo etiqueta="Contraseña" type={clave.tipo} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {clave.casilla}
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Link to="/recuperar" className={estilos.enlace}>¿Olvidaste tu contraseña?</Link>
        <Boton type="submit" cargando={cargando}>Iniciar sesión</Boton>
      </form>
      <p className={estilos.texto}>¿No tienes cuenta? <Link to="/registro" className={estilos.enlace}>Crear cuenta</Link></p>
    </MarcoDividido>
  );
}
