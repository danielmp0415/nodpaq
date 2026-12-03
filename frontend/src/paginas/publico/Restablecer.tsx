import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { restablecer } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { MedidorClave } from "../../componentes/MedidorClave";
import { useToast } from "../../componentes/Toast";
import { validarPassword } from "../../lib/password";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "../../lib/useEnvio";

function Formulario({ token }: { token: string }) {
  const toast = useToast();
  const navegar = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    validarPassword(password, confirmar);
    await restablecer(token, password);
    toast("Contraseña actualizada");
    void navegar("/login", { replace: true });
  });

  return (
    <MarcoTarjeta ancho="angosta">
      <h1 className={estilos.titulo}>Restablecer contraseña</h1>
      <form className={estilos.formulario} onSubmit={enviar}>
        <Campo etiqueta="Nueva contraseña" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <MedidorClave clave={password} datos={[]} />
        <Campo etiqueta="Confirmar contraseña" type="password" autoComplete="new-password" required value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando}>Restablecer contraseña</Boton>
      </form>
    </MarcoTarjeta>
  );
}

export function Restablecer() {
  const token = useSearchParams()[0].get("token");
  if (token) return <Formulario token={token} />;
  return (
    <MarcoTarjeta ancho="angosta">
      <h1 className={estilos.titulo}>Restablecer contraseña</h1>
      <p role="alert" className={estilos.error}>El enlace no es válido o venció</p>
      <Link to="/recuperar" className={estilos.enlace}>Solicitar un enlace nuevo</Link>
    </MarcoTarjeta>
  );
}
