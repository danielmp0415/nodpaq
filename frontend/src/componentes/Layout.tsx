import { NavLink, Outlet } from "react-router";
import type { Rol } from "../api/tipos";
import logo from "../assets/logo.svg";
import { useSesion } from "../sesion/sesion";
import estilos from "./Layout.module.css";

export const MENUS: Record<Rol, { texto: string; a: string }[]> = {
  CLIENTE: [
    { texto: "Panel", a: "/empresa" },
    { texto: "Nuevo pedido", a: "/empresa/pedidos/nuevo" },
    { texto: "Pedidos de la sucursal", a: "/empresa/pedidos" },
    { texto: "Perfil", a: "/empresa/perfil" },
  ],
  ADMIN_CLIENTE: [
    { texto: "Panel", a: "/empresa" },
    { texto: "Nuevo pedido", a: "/empresa/pedidos/nuevo" },
    { texto: "Pedidos", a: "/empresa/pedidos" },
    { texto: "Sucursales", a: "/empresa/sucursales" },
    { texto: "Perfil y empresa", a: "/empresa/perfil" },
  ],
  ADMIN_TRANSPORTISTA: [
    { texto: "Panel", a: "/transportista" },
    { texto: "Rutas", a: "/transportista/rutas" },
    { texto: "Flota", a: "/transportista/flota" },
    { texto: "Conductores", a: "/transportista/conductores" },
    { texto: "Perfil y empresa", a: "/transportista/perfil" },
  ],
  CONDUCTOR: [
    { texto: "Ruta de hoy", a: "/conductor" },
    { texto: "Mis rutas", a: "/conductor/rutas" },
    { texto: "Perfil", a: "/conductor/perfil" },
  ],
  ADMIN_PLATAFORMA: [
    { texto: "Panel", a: "/plataforma" },
    { texto: "Aprobaciones", a: "/plataforma/aprobaciones" },
    { texto: "Pedidos", a: "/plataforma/pedidos" },
    { texto: "Rutas", a: "/plataforma/rutas" },
    { texto: "Incidencias", a: "/plataforma/incidencias" },
    { texto: "Perfil", a: "/plataforma/perfil" },
  ],
};

const AVISO = "Tu cuenta está pendiente de aprobación. Puedes registrar tu flota; recibirás rutas cuando la aprobemos.";

function PieUsuario() {
  const { usuario, cerrar } = useSesion();
  if (!usuario) return null;
  const donde = [usuario.organizacion, usuario.rol === "CLIENTE" ? usuario.sucursal : null].filter(Boolean).join(" · ");
  return (
    <div className={estilos.pie}>
      <strong>{usuario.nombre}</strong>
      {donde && <span>{donde}</span>}
      <button type="button" onClick={cerrar}>Cerrar sesión</button>
    </div>
  );
}

export function Layout() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  const pendiente = usuario.rol === "ADMIN_TRANSPORTISTA" && usuario.estadoTransportista === "PENDIENTE";

  return (
    <div className={estilos.layout}>
      <aside className={estilos.barra}>
        <div className={estilos.marca}>
          <img src={logo} alt="" width={32} height={32} />
          <span>
            <small>PLATAFORMA DIGITAL</small>
            Optimización Logística
          </span>
        </div>
        <nav className={estilos.menu}>
          {MENUS[usuario.rol].map((m) => (
            <NavLink key={m.a} to={m.a} end>{m.texto}</NavLink>
          ))}
        </nav>
        <PieUsuario />
      </aside>
      <main className={estilos.contenido}>
        {pendiente && <div role="status" className={estilos.franja}>{AVISO}</div>}
        <Outlet />
      </main>
    </div>
  );
}
