import type { CSSProperties } from "react";
import type { Apariencia } from "../api/tipos";
import carga from "../assets/camiones/carga.svg?raw";
import trailer from "../assets/camiones/trailer.svg?raw";
import estilos from "./IlustracionCamion.module.css";

const SVG = { carga, trailer };

// Los SVG pintan la carrocería con var(--color-camion) (y tonos de él con color-mix), por eso van en línea.
export function IlustracionCamion({ modelo, color }: Apariencia) {
  return (
    <div
      className={estilos.ilustracion}
      style={{ "--color-camion": color } as CSSProperties}
      // SVG propio del repo, no viene del usuario.
      dangerouslySetInnerHTML={{ __html: SVG[modelo] }}
    />
  );
}
