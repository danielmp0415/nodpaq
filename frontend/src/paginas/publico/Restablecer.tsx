import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { restablecer } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "./useEnvio";

// Lanza el mensaje de validación para que `useEnvio` lo muestre sin llamar a la API.
export function validarPassword(password: string, confirmar: string) {
  if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres");
  if (password !== confirmar) throw new Error("Las contraseñas no coinciden");
}

export function Restablecer() {
  const token = useSearchParams()[0].get("token") ?? "";
  const navegar = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    validarPassword(password, confirmar);
    await restablecer(token, password);
    void navegar("/login", { replace: true });
  });

  return (
    <MarcoTarjeta ancho="angosta">
      <h1 className={estilos.titulo}>Restablecer contraseña</h1>
      <form className={estilos.formulario} onSubmit={enviar}>
        <Campo etiqueta="Nueva contraseña" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Campo etiqueta="Confirmar contraseña" type="password" autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando}>Restablecer contraseña</Boton>
      </form>
    </MarcoTarjeta>
  );
}
