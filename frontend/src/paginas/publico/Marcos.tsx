import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import logo from "../../assets/logo.svg";
import camion from "../../assets/landing/camion-estacionado.webp";
import estilos from "./Marcos.module.css";

function Marca() {
  return (
    <Link to="/" className={estilos.marca}>
      <img src={logo} alt="" />
      <span><small>Plataforma digital de</small>Optimización Logística</span>
    </Link>
  );
}

// Pantalla dividida del login (03 y 03b): panel de marca a la izquierda, formulario a la derecha.
export function MarcoDividido({ children }: { children: ReactNode }) {
  return (
    <div className={estilos.dividido}>
      <aside className={estilos.panel}>
        <Marca />
        <img className={estilos.foto} src={camion} alt="" />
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
