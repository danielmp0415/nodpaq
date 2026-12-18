import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import camion from "../../assets/landing/camion-estacionado.webp";
import camion700 from "../../assets/landing/camion-estacionado-700.webp";
import { Logo } from "../../componentes/Logo";
import estilos from "./Marcos.module.css";

function Marca() {
  return (
    <Link to="/" className={estilos.marca}>
      <Logo animado className={estilos.logo} />
    </Link>
  );
}

// Pantalla dividida del login (03 y 03b): panel de marca a la izquierda, formulario a la derecha.
export function MarcoDividido({ children }: { children: ReactNode }) {
  return (
    <div className={estilos.dividido}>
      <aside className={estilos.panel}>
        <Marca />
        {/* Cubre el panel: en escritorio lo que manda suele ser el alto (foto 3:4), en el teléfono el ancho. */}
        <img className={estilos.foto} src={camion} srcSet={`${camion700} 700w, ${camion} 1050w`}
          sizes="(max-width: 767px) 100vw, max(44.5vw, 75vh)" fetchPriority="high" alt="" />
        <div className={estilos.lema}>
          <h2>Comparte el camión. Paga solo tu parte.</h2>
        </div>
        <div className={estilos.via} />
      </aside>
      <main className={estilos.contenido}>{children}</main>
    </div>
  );
}

// Cabecera roja y tarjeta centrada (02, 02c, 04).
export function MarcoTarjeta({ ancho, children }: { ancho: "angosta" | "ancha"; children: ReactNode }) {
  return (
    <>
      <header className={estilos.cabecera}>
        <Marca />
        <Link to="/login">Iniciar sesión</Link>
      </header>
      <main className={`${estilos.tarjeta} ${estilos[ancho]}`}>{children}</main>
    </>
  );
}

// Casilla que alterna los campos de contraseña entre texto oculto y visible.
export function useMostrarClave() {
  const [mostrar, setMostrar] = useState(false);
  const casilla = (
    <label className={estilos.casilla}>
      <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} />Mostrar contraseña
    </label>
  );
  return { tipo: mostrar ? "text" : "password", casilla };
}
