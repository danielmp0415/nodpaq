import type { ReactNode } from "react";
import { Link } from "react-router";
import estilos from "./Encabezado.module.css";

export type PropsEncabezado = { titulo: string; texto: string; sinNuevo?: boolean; children?: ReactNode };

// Título de página de empresa con el botón "+ Nuevo pedido" (la plataforma no crea pedidos).
// `children`: acciones extra a la derecha, junto al botón (p. ej. "Volver a este mes").
export const Encabezado = ({ titulo, texto, sinNuevo, children }: PropsEncabezado) => (
  <header className={estilos.encabezado}>
    <div><h1>{titulo}</h1><p>{texto}</p></div>
    <div className={estilos.acciones}>
      {children}
      {!sinNuevo && <Link to="/empresa/pedidos/nuevo" className={estilos.nuevo}>+ Nuevo pedido</Link>}
    </div>
  </header>
);
