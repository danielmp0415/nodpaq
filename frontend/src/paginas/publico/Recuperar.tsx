import { useState } from "react";
import { Link } from "react-router";
import { recuperar } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "./useEnvio";

export function Recuperar() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const { cargando, enviar } = useEnvio(async () => {
    await recuperar(email).catch(() => undefined); // el backend responde igual exista o no el correo
    setEnviado(true);
  });

  return (
    <MarcoTarjeta ancho="angosta">
      <h1 className={estilos.titulo}>Recuperar contraseña</h1>
      {enviado ? (
        <>
          <div className={estilos.exito}>
            <strong>Solicitud recibida</strong>
            Si {email} está registrado, te enviamos un enlace para cambiar la contraseña. El enlace vence en 30 minutos. Si no te llega en unos minutos, revisa la carpeta de spam.
          </div>
          <Link to="/login" className={estilos.secundario}>Volver a iniciar sesión</Link>
        </>
      ) : (
        <form className={estilos.formulario} onSubmit={enviar}>
          <p className={estilos.texto}>Escribe el correo de tu cuenta y te enviaremos un enlace para cambiar la contraseña.</p>
          <Campo etiqueta="Correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Boton type="submit" cargando={cargando}>Enviar enlace</Boton>
          <Link to="/login" className={estilos.secundario}>Volver a iniciar sesión</Link>
        </form>
      )}
    </MarcoTarjeta>
  );
}
