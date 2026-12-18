import { Banknote, Bug, Building2, LogOut, Map, Menu, MessageSquareWarning, Navigation, X, Package, PackagePlus, Receipt, Route, Truck, TriangleAlert, User, Users, LayoutDashboard, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import type { Rol } from "../api/tipos";
import { useSesion } from "../sesion/sesion";
import { iniciales } from "../lib/formato";
import { EstadoCola } from "../paginas/conductor/EstadoCola";
import { Campana } from "./Campana";
import { Logo } from "./Logo";
import { LogoEmpresa } from "./LogoEmpresa";
import estilos from "./Layout.module.css";

export const MENUS: Record<Rol, { texto: string; a: string; icono: LucideIcon }[]> = {
  CLIENTE: [
    { texto: "Panel", a: "/empresa", icono: LayoutDashboard },
    { texto: "Nuevo pedido", a: "/empresa/pedidos/nuevo", icono: PackagePlus },
    { texto: "Pedidos de la sucursal", a: "/empresa/pedidos", icono: Package },
    { texto: "Facturación", a: "/empresa/facturacion", icono: Receipt },
    { texto: "Perfil", a: "/empresa/perfil", icono: User },
  ],
  ADMIN_CLIENTE: [
    { texto: "Panel", a: "/empresa", icono: LayoutDashboard },
    { texto: "Nuevo pedido", a: "/empresa/pedidos/nuevo", icono: PackagePlus },
    { texto: "Pedidos", a: "/empresa/pedidos", icono: Package },
    { texto: "Facturación", a: "/empresa/facturacion", icono: Receipt },
    { texto: "Sucursales", a: "/empresa/sucursales", icono: Building2 },
    { texto: "Usuarios", a: "/empresa/usuarios", icono: Users },
    { texto: "Perfil y empresa", a: "/empresa/perfil", icono: User },
  ],
  ADMIN_TRANSPORTISTA: [
    { texto: "Panel", a: "/transportista", icono: LayoutDashboard },
    { texto: "Rutas", a: "/transportista/rutas", icono: Route },
    { texto: "Flota", a: "/transportista/flota", icono: Truck },
    { texto: "Conductores", a: "/transportista/conductores", icono: Users },
    { texto: "Ganancias", a: "/transportista/ganancias", icono: Banknote },
    { texto: "Reclamos", a: "/transportista/reclamos", icono: MessageSquareWarning },
    { texto: "Perfil y empresa", a: "/transportista/perfil", icono: User },
  ],
  CONDUCTOR: [
    { texto: "Ruta de hoy", a: "/conductor", icono: Navigation },
    { texto: "Mis rutas", a: "/conductor/rutas", icono: Map },
    { texto: "Perfil", a: "/conductor/perfil", icono: User },
  ],
  ADMIN_PLATAFORMA: [
    { texto: "Panel", a: "/plataforma", icono: LayoutDashboard },
    { texto: "Transportistas", a: "/plataforma/aprobaciones", icono: Truck },
    { texto: "Empresas", a: "/plataforma/empresas", icono: Building2 },
    { texto: "Pedidos", a: "/plataforma/pedidos", icono: Package },
    { texto: "Rutas", a: "/plataforma/rutas", icono: Route },
    { texto: "Incidencias", a: "/plataforma/incidencias", icono: TriangleAlert },
    { texto: "Reclamos", a: "/plataforma/reclamos", icono: MessageSquareWarning },
    { texto: "Liquidaciones", a: "/plataforma/liquidaciones", icono: Banknote },
    { texto: "Cobros", a: "/plataforma/cobros", icono: Receipt },
    { texto: "Errores", a: "/plataforma/errores", icono: Bug },
    { texto: "Perfil", a: "/plataforma/perfil", icono: User },
  ],
};

// Los demás ítems quedan resaltados también en sus páginas de detalle (/…/pedidos/12).
const SOLO_EXACTA = new Set(["Panel", "Ruta de hoy", "Nuevo pedido"]);

// Solo el ítem más específico: /empresa/pedidos/nuevo resalta "Nuevo pedido" y no también "Pedidos".
function itemActivo(menu: { texto: string; a: string }[], ruta: string): string | undefined {
  const coincide = (m: { texto: string; a: string }) => ruta === m.a || (!SOLO_EXACTA.has(m.texto) && ruta.startsWith(`${m.a}/`));
  return menu.filter(coincide).sort((x, y) => y.a.length - x.a.length)[0]?.a;
}

const ROLES: Record<Rol, string> = {
  CLIENTE: "Usuario de sucursal",
  ADMIN_CLIENTE: "Administrador de empresa",
  ADMIN_TRANSPORTISTA: "Administrador de transportista",
  CONDUCTOR: "Conductor",
  ADMIN_PLATAFORMA: "Administrador de la plataforma",
};

const AVISO = "Tu cuenta está pendiente de aprobación. Puedes registrar tu flota; recibirás rutas cuando la aprobemos.";

function PieUsuario() {
  const { usuario, cerrar } = useSesion();
  if (!usuario) return null;
  const donde = [usuario.organizacion, usuario.rol === "CLIENTE" ? usuario.sucursal : null].filter(Boolean).join(" · ");
  const cliente = usuario.rol === "CLIENTE" || usuario.rol === "ADMIN_CLIENTE";
  const quien = usuario.organizacion ?? usuario.nombre;
  const inicial = <span aria-hidden="true">{iniciales(quien)}</span>;
  return (
    <div className={estilos.pie}>
      <div className={estilos.identidad}>
        <span className={estilos.avatar}>{cliente ? <LogoEmpresa nombre={quien} respaldo={inicial} /> : inicial}</span>
        <div className={estilos.quien}>
          <strong>{usuario.nombre}</strong>
          {donde && <span>{donde}</span>}
          <span className={estilos.rol}>{ROLES[usuario.rol]}</span>
        </div>
      </div>
      <button type="button" className={estilos.salir} onClick={cerrar}><LogOut size={16} aria-hidden="true" />Cerrar sesión</button>
    </div>
  );
}

// En el teléfono el botón despliega el menú (salvo al conductor, que lo ve siempre). La campana va junto a la marca
// (la plataforma no tiene): así el título de cada página empieza a la misma altura para los cinco roles.
function Marca({ plegable, abierto, alternar }: { plegable: boolean; abierto: boolean; alternar: () => void }) {
  const conCampana = useSesion().usuario?.rol !== "ADMIN_PLATAFORMA";
  return (
    <div className={estilos.marca}>
      <Logo className={estilos.logo} />
      {conCampana && <Campana />}
      {plegable && (
        <button type="button" className={estilos.alternar} aria-expanded={abierto} aria-label="Menú" onClick={alternar}>
          {abierto ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}

export function Layout() {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
  if (!usuario) return null;
  const activo = itemActivo(MENUS[usuario.rol], pathname);
  const pendiente = usuario.rol === "ADMIN_TRANSPORTISTA" && usuario.estadoTransportista === "PENDIENTE";
  const plegable = usuario.rol !== "CONDUCTOR";

  return (
    <div className={`${estilos.layout} ${plegable ? estilos.plegable : ""} ${abierto ? estilos.abierto : ""}`}>
      <aside className={estilos.barra} aria-label="Menú lateral">
        <Marca plegable={plegable} abierto={abierto} alternar={() => setAbierto(!abierto)} />
        <nav className={estilos.menu}>
          {MENUS[usuario.rol].map((m) => (
            <Link key={m.a} to={m.a} viewTransition onClick={() => setAbierto(false)} aria-current={m.a === activo ? "page" : undefined}><m.icono size={16} strokeWidth={1.5} aria-hidden="true" />{m.texto}</Link>
          ))}
        </nav>
        <PieUsuario />
      </aside>
      <main className={estilos.contenido}>
        {pendiente && <div role="status" className={estilos.franja}>{AVISO}</div>}
        {usuario.rol === "CONDUCTOR" && <EstadoCola />}
        <Outlet />
      </main>
    </div>
  );
}
