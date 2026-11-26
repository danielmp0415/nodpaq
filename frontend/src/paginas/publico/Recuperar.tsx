import { useState } from "react";
import { Link } from "react-router";
import { recuperar } from "../../api/auth";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";
import { useEnvio } from "../../lib/useEnvio";

export function Recuperar() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const { error, cargando, enviar } = useEnvio(async () => {
    await recuperar(email); // el backend responde 204 exista o no el correo; un fallo de red sí se muestra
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
          <p className={estilos.texto}>Escribe el correo de tu cuenta. Si está registrado, te enviaremos un enlace para cambiar la contraseña.</p>
          <Campo etiqueta="Correo" type="email" placeholder="nombre@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p role="alert" className={estilos.error}>{error}</p>}
          <Boton type="submit" cargando={cargando}>Enviar enlace</Boton>
          <Link to="/login" className={estilos.secundario}>Volver a iniciar sesión</Link>
        </form>
      )}
    </MarcoTarjeta>
  );
}
