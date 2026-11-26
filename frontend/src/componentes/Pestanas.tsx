import { NavLink } from "react-router";
import estilos from "./Pestanas.module.css";

export function Pestanas({ items }: { items: { texto: string; a: string }[] }) {
  return (
    <nav className={estilos.pestanas}>
      {items.map((i) => (
        <NavLink key={i.a} to={i.a} end>{i.texto}</NavLink>
      ))}
    </nav>
  );
}
