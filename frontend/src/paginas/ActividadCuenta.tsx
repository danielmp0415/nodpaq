import { cerrarOtrasSesiones, obtenerActividad, type Actividad } from "../api/perfil";
import { useState } from "react";
import { Boton } from "../componentes/Boton";
import { Campo } from "../componentes/Campo";
import { Modal } from "../componentes/Modal";
import { Paginacion } from "../componentes/Paginacion";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { fechaCorta, hora } from "../lib/formato";
import { useDatos } from "../lib/useDatos";
import { useEnvio } from "../lib/useEnvio";
import { usePagina } from "../lib/usePagina";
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
  const { visibles, paginacion } = usePagina(filas, 5);
  return (
    <>
      <ul className={estilos.actividad} aria-label="Actividad reciente">
        {visibles.map((a, i) => (
          <li key={`${a.en}-${i}`}>
            <span>{TEXTOS[a.tipo] ?? a.tipo}</span>
            <span className={estilos.texto}>{`${a.navegador} · ${fechaCorta(a.en)} ${hora(a.en)}`}</span>
          </li>
        ))}
      </ul>
      <Paginacion {...paginacion} />
    </>
  );
}

function ModalCerrar({ cerrar }: { cerrar: (hecho: boolean) => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    await cerrarOtrasSesiones(password);
    toast("Se cerraron las demás sesiones");
    cerrar(true);
  });
  return (
    <Modal titulo="Cerrar las demás sesiones" abierto alCerrar={() => cerrar(false)}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <p className={estilos.texto}>Los demás dispositivos tendrán que volver a entrar (y a pedir el código, si usas dos pasos). Este sigue abierto.</p>
        <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error || undefined} />
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={() => cerrar(false)}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Cerrar sesiones</Boton>
        </div>
      </form>
    </Modal>
  );
}

/** Sección «Seguridad» del perfil: lo que pasó en la cuenta (90 días, sin IP) y cerrar los demás dispositivos. */
export function ActividadCuenta() {
  const { datos, error, recargar } = useDatos(obtenerActividad, []);
  const [abierto, setAbierto] = useState(false);
  const cerrar = (hecho: boolean) => {
    setAbierto(false);
    if (hecho) recargar();
  };
  return (
    <Tarjeta className={`${estilos.seccion} ${estilos.formulario}`}>
      <div className={estilos.cabecera}>
        <h2>Actividad de la cuenta</h2>
        <p className={estilos.texto}>Los últimos accesos y cambios de seguridad. Si ves algo que no reconoces, cambia la contraseña.</p>
      </div>
      {error && <p className={estilos.texto}>No se pudo cargar la actividad.</p>}
      {datos?.length === 0 && <p className={estilos.texto}>Todavía no hay actividad.</p>}
      {!!datos?.length && <Lista filas={datos} />}
      <div className={estilos.acciones}><Boton type="button" variante="secundario" onClick={() => setAbierto(true)}>Cerrar las demás sesiones</Boton></div>
      {abierto && <ModalCerrar cerrar={cerrar} />}
    </Tarjeta>
  );
}
