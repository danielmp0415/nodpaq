import { abrirSesion } from "./cierre";
import { api } from "./cliente";
import type { RegistroEmpresa, RegistroTransportista, Rol } from "./tipos";

// El token no llega a la app: viaja en una cookie HttpOnly, igual que el del dispositivo recordado.
type Credencial = { rol: Rol };
export type RespuestaLogin = Credencial | { requiereCodigo: true; desafio: string };

// Ningún llamado de autenticación debe disparar "sesión expirada" por una cookie vieja.
const post = <T>(ruta: string, cuerpo: unknown) => api<T>(ruta, { metodo: "POST", cuerpo, ignorar401: true });

const entrar = <T extends object>(ruta: string, cuerpo: unknown) => abrirSesion(() => post<T>(ruta, cuerpo));

export const login = (email: string, password: string) => entrar<RespuestaLogin>("/auth/login", { email, password });

export const verificarCodigo = (desafio: string, codigo: string, recordar: boolean) =>
  entrar<Credencial>("/auth/verificar-codigo", { desafio, codigo, ...(recordar && { recordar }) });

export const reenviarCodigo = (desafio: string) => post<void>("/auth/reenviar-codigo", { desafio });
export const registrarEmpresa = (datos: RegistroEmpresa) => entrar<Credencial>("/auth/registro/empresa", datos);
export const registrarTransportista = (datos: RegistroTransportista) => entrar<Credencial>("/auth/registro/transportista", datos);
export const recuperar = (email: string) => post<void>("/auth/recuperar", { email });
export const restablecer = (token: string, password: string) => post<void>("/auth/restablecer", { token, password });
