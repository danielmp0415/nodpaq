import { Link } from "react-router";
import estilos from "./Encabezado.module.css";

export type PropsEncabezado = { titulo: string; texto: string };

// Título de página de empresa con el botón "+ Nuevo pedido".
export const Encabezado = ({ titulo, texto }: PropsEncabezado) => (
  <header className={estilos.encabezado}>
    <div><h1>{titulo}</h1><p>{texto}</p></div>
    <Link to="/empresa/pedidos/nuevo" className={estilos.nuevo}>+ Nuevo pedido</Link>
  </header>
);
