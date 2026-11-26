import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/cliente";
import type { PerfilDTO, Rol } from "../api/tipos";

type Usuario = { rol: Rol; nombre: string; organizacion: string | null; sucursal: string | null; estadoTransportista: string | null };
type Sesion = {
  usuario: Usuario | null;
  iniciar: (token: string) => Promise<void>;
  cerrar: () => void;
  renombrar: (nombre: string) => void;
  aviso: string | null;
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

function rolDelToken(token: string): Rol {
  const payload = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
  return (JSON.parse(atob(payload)) as { rol: Rol }).rol;
}

function aUsuario(token: string, p: PerfilDTO): Usuario {
  const org = p.organizacion;
  return {
    rol: rolDelToken(token),
    nombre: p.nombre,
    organizacion: org?.nombre ?? null,
    sucursal: p.sucursal?.nombre ?? null,
    estadoTransportista: org?.tipo === "TRANSPORTISTA" ? org.estado : null,
  };
}

type Acciones = { setUsuario: (u: Usuario) => void; cerrar: () => void; setAviso: (a: string) => void; setCargando: (c: boolean) => void };

// Restaura la sesión guardada y escucha la expiración que emite el cliente de API.
function useRestaurarSesion({ setUsuario, cerrar, setAviso, setCargando }: Acciones) {
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api<PerfilDTO>("/perfil").then(
        (perfil) => { setUsuario(aUsuario(token, perfil)); setCargando(false); },
        () => { localStorage.removeItem("token"); setCargando(false); },
      );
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
  const [cargando, setCargando] = useState(() => localStorage.getItem("token") !== null);

  const cerrar = useCallback(() => {
    localStorage.removeItem("token");
    setUsuario(null);
  }, []);

  const iniciar = useCallback(async (token: string) => {
    localStorage.setItem("token", token);
    const perfil = await api<PerfilDTO>("/perfil");
    setAviso(null);
    setUsuario(aUsuario(token, perfil));
  }, []);

  const renombrar = useCallback((nombre: string) => setUsuario((u) => u && { ...u, nombre }), []);

  useRestaurarSesion({ setUsuario, cerrar, setAviso, setCargando });

  const valor = useMemo(() => ({ usuario, iniciar, cerrar, renombrar, aviso, cargando }), [usuario, iniciar, cerrar, renombrar, aviso, cargando]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSesion requiere SesionProvider");
  return s;
}
