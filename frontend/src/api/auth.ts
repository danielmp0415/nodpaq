import { api } from "./cliente";
import type { RegistroEmpresa, RegistroTransportista, Rol } from "./tipos";

type Credencial = { token: string; rol: Rol };
export type RespuestaLogin = Credencial | { requiereCodigo: true; desafio: string };

// Ningún llamado de autenticación debe disparar "sesión expirada" por un token viejo guardado.
const post = <T>(ruta: string, cuerpo: unknown) => api<T>(ruta, { metodo: "POST", cuerpo, ignorar401: true });

export function login(email: string, password: string): Promise<RespuestaLogin> {
  const dispositivo = localStorage.getItem("dispositivo") ?? undefined;
  return post("/auth/login", { email, password, dispositivo });
}

export const verificarCodigo = (desafio: string, codigo: string, recordar: boolean) =>
  post<Credencial & { dispositivo?: string }>("/auth/verificar-codigo", { desafio, codigo, ...(recordar && { recordar }) });

export const reenviarCodigo = (desafio: string) => post<void>("/auth/reenviar-codigo", { desafio });
export const registrarEmpresa = (datos: RegistroEmpresa) => post<Credencial>("/auth/registro/empresa", datos);
export const registrarTransportista = (datos: RegistroTransportista) => post<Credencial>("/auth/registro/transportista", datos);
export const recuperar = (email: string) => post<void>("/auth/recuperar", { email });
export const restablecer = (token: string, password: string) => post<void>("/auth/restablecer", { token, password });
