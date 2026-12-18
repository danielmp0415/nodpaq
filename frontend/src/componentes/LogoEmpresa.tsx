import { useCallback, type ReactNode } from "react";
import { obtenerLogo } from "../api/perfil";
import { useDatos } from "../lib/useDatos";

type Props = { nombre: string; className?: string; version?: number; respaldo?: ReactNode };

/** El logo de la empresa del usuario, si tiene. Sin logo o si no carga muestra `respaldo` (o nada). `version` lo vuelve a pedir. */
export function LogoEmpresa({ nombre, className, version = 0, respaldo = null }: Props) {
  const { datos: logo } = useDatos(obtenerLogo, [version]);
  const mostrar = useCallback((img: HTMLImageElement | null) => {
    if (!img || !logo) return;
    const url = URL.createObjectURL(logo);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [logo]);
  return logo ? <img ref={mostrar} className={className} alt={`Logo de ${nombre}`} /> : respaldo;
}
