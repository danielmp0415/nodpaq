import { useState, type ChangeEvent } from "react";
import { quitarLogo, subirLogo } from "../api/perfil";
import { Boton } from "../componentes/Boton";
import { LogoEmpresa } from "../componentes/LogoEmpresa";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { iniciales } from "../lib/formato";
import { useEnvio } from "../lib/useEnvio";
import estilos from "./Perfil.module.css";

const MAX_BYTES = 1024 * 1024;
const INVALIDO = "El logo debe ser JPG o PNG de hasta 1 MB";
const valido = (f: File) => ["image/png", "image/jpeg"].includes(f.type) && f.size <= MAX_BYTES;

// Subir (validado antes de enviar) y quitar; `version` hace que la vista previa se vuelva a pedir.
function useLogo(tieneLogo: boolean) {
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const [hay, setHay] = useState(tieneLogo);
  const [invalido, setInvalido] = useState(false);
  const tras = (mensaje: string, queda: boolean) => {
    setHay(queda);
    setVersion((v) => v + 1);
    toast(mensaje);
  };
  const quitar = useEnvio(async () => tras(await quitarLogo().then(() => "Logo quitado"), false));
  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo
    setInvalido(!!f && !valido(f));
    if (f && valido(f)) subirLogo(f).then(() => tras("Logo actualizado", true), () => toast(INVALIDO));
  };
  return { version, hay, invalido, quitar, elegir };
}

/** Solo ADMIN_CLIENTE: el logo sale en el menú y en los recibos de su empresa. */
export function LogoOrganizacion({ nombre, tieneLogo }: { nombre: string; tieneLogo: boolean }) {
  const { version, hay, invalido, quitar, elegir } = useLogo(tieneLogo);
  const inicial = <span aria-hidden="true">{iniciales(nombre)}</span>;
  return (
    <Tarjeta className={`${estilos.seccion} ${estilos.formulario}`}>
      <div className={estilos.cabecera}>
        <h2>Logo de la empresa</h2>
        <p className={estilos.texto}>Sale en el menú y en los recibos. JPG o PNG de hasta 1 MB; mejor cuadrado o con fondo blanco.</p>
      </div>
      <div className={estilos.logoFila}>
        <span className={estilos.logoMarco}>{hay ? <LogoEmpresa nombre={nombre} version={version} respaldo={inicial} /> : inicial}</span>
        <div className={estilos.logoAcciones}>
          <label className={estilos.subir}>Subir logo<input type="file" className="solo-lector" accept="image/png,image/jpeg" onChange={elegir} /></label>
          {hay && (
            <form onSubmit={quitar.enviar}>
              <Boton type="submit" variante="secundario" cargando={quitar.cargando}>Quitar logo</Boton>
            </form>
          )}
        </div>
      </div>
      {invalido && <p role="alert" className={estilos.error}>{INVALIDO}</p>}
    </Tarjeta>
  );
}
