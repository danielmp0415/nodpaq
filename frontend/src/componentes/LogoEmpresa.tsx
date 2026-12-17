import { useCallback } from "react";
import { obtenerLogo } from "../api/perfil";
import { useDatos } from "../lib/useDatos";

type Props = { nombre: string; className?: string; version?: number };

/** El logo de la empresa del usuario, si tiene. Sin logo o si no carga, no ocupa lugar. `version` lo vuelve a pedir. */
export function LogoEmpresa({ nombre, className, version = 0 }: Props) {
  const { datos: logo } = useDatos(obtenerLogo, [version]);
  const mostrar = useCallback((img: HTMLImageElement | null) => {
    if (!img || !logo) return;
    const url = URL.createObjectURL(logo);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [logo]);
  return logo ? <img ref={mostrar} className={className} alt={`Logo de ${nombre}`} /> : null;
}
