import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cerrarEnServidor, completarCierre } from "../api/cierre";
import { api, ErrorApi } from "../api/cliente";
import { borrarCopiaRutas } from "../lib/rutasConCopia";
import type { PerfilDTO, Rol } from "../api/tipos";

type Usuario = { id: number; rol: Rol; nombre: string; organizacion: string | null; sucursal: string | null; estadoTransportista: string | null };
export type Desafio = { desafio: string; email: string };
type Sesion = {
  usuario: Usuario | null;
  iniciar: () => Promise<void>; // tras un login correcto: la cookie ya está puesta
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

function aUsuario(p: PerfilDTO): Usuario {
  const org = p.organizacion;
  return {
    id: p.id,
    rol: p.rol,
    nombre: p.nombre,
    organizacion: org?.nombre ?? null,
    sucursal: p.sucursal?.nombre ?? null,
    estadoTransportista: org?.tipo === "TRANSPORTISTA" ? org.estado : null,
  };
}

// La cookie es HttpOnly y la app no puede verla: el rol guardado dice que hay una sesión que restaurar.
// No autoriza nada: el rol bueno es el que devuelve /perfil y los permisos los revisa el backend.
const ROL = "rol";
// Último usuario del conductor: sin señal, la app reabre con él en vez de cerrar la sesión (modo sin conexión).
// Se guarda solo lo que muestra la app (no el perfil entero con correo, cédula y licencia).
const USUARIO = "usuario";
// Solo se guarda un rol de la lista: lo que venga de la red no llega tal cual a localStorage.
const rolConocido = (rol: unknown): rol is Rol => typeof rol === "string" && Object.hasOwn(PANELES, rol);
function guardarUsuario(u: Usuario): void {
  if (!rolConocido(u.rol)) return;
  localStorage.setItem(ROL, u.rol);
  if (u.rol === "CONDUCTOR") localStorage.setItem(USUARIO, JSON.stringify(u));
}
// Lo guardado se puede haber alterado: se usa solo si sigue siendo un conductor con id.
function leerConductor(): Usuario | null {
  try {
    const u = JSON.parse(localStorage.getItem(USUARIO) ?? "null") as Partial<Usuario> | null;
    return u?.rol === "CONDUCTOR" && typeof u.id === "number" ? (u as Usuario) : null;
  } catch {
    return null;
  }
}
function usuarioSinRed(e: unknown): Usuario | null {
  const sinRed = e instanceof ErrorApi && e.status === 0;
  return sinRed && localStorage.getItem(ROL) === "CONDUCTOR" ? leerConductor() : null;
}

// La cola de confirmaciones no se borra: se envía cuando vuelve a entrar el mismo conductor.
const olvidarDatosLocales = () => { [ROL, USUARIO].forEach((c) => localStorage.removeItem(c)); borrarCopiaRutas(); };
// Claves de versiones anteriores, que se borran al arrancar: los tokens que ahora van en cookies y el perfil entero.
const CLAVES_VIEJAS = ["token", "dispositivo", "perfil"];

const pedirUsuario = async (): Promise<Usuario> => {
  const usuario = aUsuario(await api<PerfilDTO>("/perfil"));
  guardarUsuario(usuario);
  return usuario;
};

/** Datos de quien acaba de entrar. Si no llegan, cierra la sesión: la cookie ya está puesta, pero la app no llegó a entrar. */
function estrenarSesion(): Promise<Usuario> {
  olvidarDatosLocales(); // pudo quedar algo de otra persona si su sesión no se pudo restaurar
  return pedirUsuario().catch((e: unknown) => {
    void cerrarEnServidor();
    throw e;
  });
}

type Acciones = { setUsuario: (u: Usuario) => void; salir: () => void; setAviso: (a: string) => void; setCargando: (c: boolean) => void };
const REINTENTO_MS = 60_000;

// Un cierre hecho sin conexión se completa al abrir la app, al volver la señal y cada minuto (solo si hay uno pendiente).
function useCierrePendiente() {
  useEffect(() => {
    const completar = () => void completarCierre();
    completar();
    window.addEventListener("online", completar);
    const intervalo = setInterval(completar, REINTENTO_MS);
    return () => { window.removeEventListener("online", completar); clearInterval(intervalo); };
  }, []);
}

// Restaura la sesión guardada y escucha la expiración que emite el cliente de API.
function useRestaurarSesion({ setUsuario, salir, setAviso, setCargando }: Acciones) {
  useEffect(() => {
    CLAVES_VIEJAS.forEach((c) => localStorage.removeItem(c));
    if (localStorage.getItem(ROL) === null) olvidarDatosLocales();
    else {
      completarCierre()
        .then(pedirUsuario)
        .then(setUsuario)
        .catch((e: unknown) => {
          const guardado = usuarioSinRed(e);
          if (guardado) return setUsuario(guardado);
          // Un 401 ya avisa con el evento "sesion-expirada". Cualquier otro fallo no dice nada de la sesión: no se cierra.
          if (!(e instanceof ErrorApi && e.status === 401)) setAviso("No se pudo restaurar la sesión: recarga la página o vuelve a iniciar sesión");
        })
        .finally(() => setCargando(false));
    }
    const alExpirar = () => {
      salir();
      setAviso("Tu sesión expiró, vuelve a iniciar sesión");
    };
    window.addEventListener("sesion-expirada", alExpirar);
    return () => window.removeEventListener("sesion-expirada", alExpirar);
  }, [setUsuario, salir, setAviso, setCargando]);
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [desafio, guardarDesafio] = useState<Desafio | null>(null);
  const [cargando, setCargando] = useState(() => localStorage.getItem(ROL) !== null);

  const salir = useCallback(() => {
    olvidarDatosLocales();
    setUsuario(null);
    guardarDesafio(null);
  }, []);

  const cerrar = useCallback(() => {
    salir(); // al instante, también sin conexión
    void cerrarEnServidor();
  }, [salir]);

  const iniciar = useCallback(async () => {
    const usuario = await estrenarSesion();
    setAviso(null);
    guardarDesafio(null);
    setUsuario(usuario);
  }, []);

  const renombrar = useCallback((nombre: string) => setUsuario((u) => u && { ...u, nombre }), []);

  useCierrePendiente();
  useRestaurarSesion({ setUsuario, salir, setAviso, setCargando });

  const valor = useMemo(() => ({ usuario, iniciar, cerrar, renombrar, aviso, cargando, desafio, guardarDesafio }), [usuario, iniciar, cerrar, renombrar, aviso, cargando, desafio]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSesion requiere SesionProvider");
  return s;
}
