import type { HTMLAttributes } from "react";
import estilos from "./Tarjeta.module.css";

export function Tarjeta({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`${estilos.tarjeta} ${className}`} />;
}
