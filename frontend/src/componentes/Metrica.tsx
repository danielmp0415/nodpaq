import type { ReactNode } from "react";
import comun from "../paginas/empresa/Pedidos.module.css";
import estilos from "../paginas/transportista/Rutas.module.css";

/** Tarjeta de una cifra de los paneles. */
export const Metrica = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className={`${comun.tarjeta} ${estilos.metrica}`}><p className={estilos.rotulo}>{rotulo}</p>{children}</div>
);
