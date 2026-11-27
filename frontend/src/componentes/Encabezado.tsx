import { Link } from "react-router";
import estilos from "./Encabezado.module.css";

export type PropsEncabezado = { titulo: string; texto: string; sinNuevo?: boolean };

// Título de página de empresa con el botón "+ Nuevo pedido" (la plataforma no crea pedidos).
export const Encabezado = ({ titulo, texto, sinNuevo }: PropsEncabezado) => (
  <header className={estilos.encabezado}>
    <div><h1>{titulo}</h1><p>{texto}</p></div>
    {!sinNuevo && <Link to="/empresa/pedidos/nuevo" className={estilos.nuevo}>+ Nuevo pedido</Link>}
  </header>
);
