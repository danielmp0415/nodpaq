import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ErrorApi } from "../api/cliente";
import { borrarCopiaRutas } from "../lib/rutasConCopia";
import type { PerfilDTO, Rol } from "../api/tipos";

type Usuario = { id: number; rol: Rol; nombre: string; organizacion: string | null; sucursal: string | null; estadoTransportista: string | null };
export type Desafio = { desafio: string; email: string };
type Sesion = {
  usuario: Usuario | null;
  iniciar: (token: string) => Promise<void>;
  cerrar: () => void;
  renombrar: (nombre: string) => void;
  aviso: string | null;
  desafio: Desafio | null; // paso 2 del login; solo en memoria, una recarga lo descarta
  guardarDesafio: (d: Desafio | null) => void;
  cargando: boolean; // true mientras se restaura la sesión guardada
};

const PANELES: Record<Rol, string> = {
  ADMIN_CLIENTE: "/empresa",
  CLIENTE: "/empresa",
  ADMIN_TRANSPORTISTA: "/transportista",
  CONDUCTOR: "/conductor",
  ADMIN_PLATAFORMA: "/plataforma",
};
export const panelDeRol = (rol: Rol) => PANELES[rol];

const Contexto = createContext<Sesion | null>(null);

function datosDelToken(token: string): { rol: Rol; id?: number } {
  const payload = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(payload)) as { rol: Rol; id?: number };
}
const rolDelToken = (token: string): Rol => datosDelToken(token).rol;

function aUsuario(token: string, p: PerfilDTO): Usuario {
  const org = p.organizacion;
  return {
    id: p.id,
    rol: rolDelToken(token),
    nombre: p.nombre,
    organizacion: org?.nombre ?? null,
    sucursal: p.sucursal?.nombre ?? null,
    estadoTransportista: org?.tipo === "TRANSPORTISTA" ? org.estado : null,
  };
}

// Último usuario del conductor: sin señal, la app reabre con él en vez de cerrar la sesión (modo sin conexión).
// Se guarda solo lo que muestra la app (no el perfil entero con correo, cédula y licencia).
const USUARIO = "usuario";
const guardarUsuario = (u: Usuario) => { if (u.rol === "CONDUCTOR") localStorage.setItem(USUARIO, JSON.stringify(u)); };
function usuarioSinRed(token: string, e: unknown): Usuario | null {
  const guardado = localStorage.getItem(USUARIO);
  if (!(e instanceof ErrorApi && e.status === 0) || !guardado) return null;
  const { rol, id } = datosDelToken(token);
  const usuario = JSON.parse(guardado) as Usuario;
  return rol === "CONDUCTOR" && usuario.id === id ? { ...usuario, rol } : null; // solo el de quien tiene la sesión
}

// La cola de confirmaciones no se borra: se envía cuando vuelve a entrar el mismo conductor.
// "perfil" es la clave de versiones anteriores, que guardaban el perfil entero.
const olvidarDatosLocales = () => { localStorage.removeItem(USUARIO); localStorage.removeItem("perfil"); borrarCopiaRutas(); };

type Acciones = { setUsuario: (u: Usuario) => void; cerrar: () => void; setAviso: (a: string) => void; setCargando: (c: boolean) => void };

// Restaura la sesión guardada y escucha la expiración que emite el cliente de API.
function useRestaurarSesion({ setUsuario, cerrar, setAviso, setCargando }: Acciones) {
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api<PerfilDTO>("/perfil")
        .then((perfil) => { const usuario = aUsuario(token, perfil); guardarUsuario(usuario); setUsuario(usuario); })
        .catch((e: unknown) => {
          const guardado = usuarioSinRed(token, e);
          if (guardado) return setUsuario(guardado);
          localStorage.removeItem("token");
          olvidarDatosLocales();
          // un 401 ya avisa con el evento "sesion-expirada"
          if (!(e instanceof ErrorApi && e.status === 401)) setAviso("No se pudo restaurar la sesión, vuelve a iniciar sesión");
        })
        .finally(() => setCargando(false));
    }
    const alExpirar = () => {
      cerrar();
      setAviso("Tu sesión expiró, vuelve a iniciar sesión");
    };
    window.addEventListener("sesion-expirada", alExpirar);
    return () => window.removeEventListener("sesion-expirada", alExpirar);
  }, [setUsuario, cerrar, setAviso, setCargando]);
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [desafio, guardarDesafio] = useState<Desafio | null>(null);
  const [cargando, setCargando] = useState(() => localStorage.getItem("token") !== null);

  const cerrar = useCallback(() => {
    localStorage.removeItem("token");
    olvidarDatosLocales();
    setUsuario(null);
    guardarDesafio(null);
  }, []);

  const iniciar = useCallback(async (token: string) => {
    localStorage.setItem("token", token);
    try {
      const perfil = await api<PerfilDTO>("/perfil");
      const usuario = aUsuario(token, perfil);
      guardarUsuario(usuario);
      setAviso(null);
      guardarDesafio(null);
      setUsuario(usuario);
    } catch (e) {
      localStorage.removeItem("token");
      throw e;
    }
  }, []);

  const renombrar = useCallback((nombre: string) => setUsuario((u) => u && { ...u, nombre }), []);

  useRestaurarSesion({ setUsuario, cerrar, setAviso, setCargando });

  const valor = useMemo(() => ({ usuario, iniciar, cerrar, renombrar, aviso, cargando, desafio, guardarDesafio }), [usuario, iniciar, cerrar, renombrar, aviso, cargando, desafio]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSesion requiere SesionProvider");
  return s;
}
