import { useState, type ChangeEvent } from "react";
import { quitarLogo, subirLogo } from "../api/perfil";
import { Boton } from "../componentes/Boton";
import { LogoEmpresa } from "../componentes/LogoEmpresa";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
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
  return (
    <Tarjeta className={estilos.seccion}>
      <h2>Logo de la empresa</h2>
      <p className={estilos.texto}>Sale en el menú y en los recibos. JPG o PNG de hasta 1 MB.</p>
      {hay && <LogoEmpresa nombre={nombre} className={estilos.logo} version={version} />}
      <label className={estilos.texto}>Subir logo<input type="file" accept="image/png,image/jpeg" onChange={elegir} /></label>
      {invalido && <p role="alert" className={estilos.error}>{INVALIDO}</p>}
      {hay && (
        <form className={estilos.acciones} onSubmit={quitar.enviar}>
          <Boton type="submit" variante="secundario" cargando={quitar.cargando}>Quitar logo</Boton>
        </form>
      )}
    </Tarjeta>
  );
}
