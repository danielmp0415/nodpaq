import { cerrarOtrasSesiones, obtenerActividad, type Actividad } from "../api/perfil";
import { Boton } from "../componentes/Boton";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { fechaCorta, hora } from "../lib/formato";
import { useDatos } from "../lib/useDatos";
import { useEnvio } from "../lib/useEnvio";
import estilos from "./Perfil.module.css";

const TEXTOS: Record<string, string> = {
  LOGIN: "Inicio de sesión",
  LOGIN_FALLIDO: "Intento fallido de inicio de sesión",
  CLAVE_CAMBIADA: "Contraseña cambiada",
  DOS_PASOS_ACTIVADO: "Verificación en dos pasos activada",
  DOS_PASOS_DESACTIVADO: "Verificación en dos pasos desactivada",
  SESIONES_CERRADAS: "Se cerraron las demás sesiones",
};

function Lista({ filas }: { filas: Actividad[] }) {
  return (
    <ul className={estilos.actividad} aria-label="Actividad reciente">
      {filas.map((a, i) => (
        <li key={`${a.en}-${i}`}>
          <span>{TEXTOS[a.tipo] ?? a.tipo}</span>
          <span className={estilos.texto}>{`${a.navegador} · ${fechaCorta(a.en)} ${hora(a.en)}`}</span>
        </li>
      ))}
    </ul>
  );
}

/** Sección «Seguridad» del perfil: lo que pasó en la cuenta (90 días, sin IP) y cerrar los demás dispositivos. */
export function ActividadCuenta() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useDatos(obtenerActividad, []);
  const { error, cargando, enviar } = useEnvio(async () => {
    await cerrarOtrasSesiones();
    toast("Se cerraron las demás sesiones");
    recargar();
  });
  return (
    <Tarjeta className={estilos.seccion}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <h2>Actividad de la cuenta</h2>
        <p className={estilos.texto}>Los últimos accesos y cambios de seguridad. Si ves algo que no reconoces, cambia la contraseña.</p>
        {errorCarga && <p className={estilos.texto}>No se pudo cargar la actividad.</p>}
        {datos?.length === 0 && <p className={estilos.texto}>Todavía no hay actividad.</p>}
        {!!datos?.length && <Lista filas={datos} />}
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}><Boton type="submit" variante="secundario" cargando={cargando}>Cerrar las demás sesiones</Boton></div>
      </form>
    </Tarjeta>
  );
}
