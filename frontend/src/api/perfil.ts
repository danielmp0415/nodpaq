import { api, nuloSi } from "./cliente";
import type { PerfilDTO } from "./tipos";

type CambiosOrganizacion = { contacto?: string; correo?: string; provincia?: string; direccion?: string };
export type CambiosPerfil = { nombre?: string; telefono?: string; organizacion?: CambiosOrganizacion };

export const obtenerPerfil = () => api<PerfilDTO>("/perfil");

export const actualizarPerfil = (c: CambiosPerfil) => api<PerfilDTO>("/perfil", { metodo: "PATCH", cuerpo: c });

// 401 = contraseña actual errónea, no sesión vencida. El backend cierra las demás sesiones y renueva la cookie de esta.
export const cambiarPassword = (actual: string, nueva: string) =>
  api<void>("/perfil/password", { metodo: "PATCH", cuerpo: { actual, nueva }, ignorar401: true });

export type Actividad = { tipo: string; en: string; navegador: string };
/** Las últimas 20 de la propia cuenta (sin IP). */
export const obtenerActividad = () => api<Actividad[]>("/perfil/actividad");
/** Revoca los demás tokens y dispositivos recordados; la cookie de esta sesión vuelve renovada. */
export const cerrarOtrasSesiones = (password: string) =>
  api<void>("/perfil/sesiones/cerrar-otras", { metodo: "POST", cuerpo: { password }, ignorar401: true }); // 401 = contraseña mala, no sesión vencida

export const cambiarDosPasos = (activo: boolean, password: string) =>
  api<void>("/perfil/dos-pasos", { metodo: "PATCH", cuerpo: { activo, password }, ignorar401: true });

// Pide la contraseña: 401 aquí es contraseña errónea, no sesión vencida.
export type NuevaCuenta = { banco: string; tipo: string; numero: string; titular: string; password: string };
export const guardarCuentaBancaria = (c: NuevaCuenta) =>
  api<PerfilDTO>("/perfil/cuenta-bancaria", { metodo: "PUT", cuerpo: c, ignorar401: true });

/** Logo de la empresa del usuario (AC y CL); null si no tiene. */
export const obtenerLogo = () => nuloSi(404, api<Blob>("/perfil/logo", { blob: true }));
export const subirLogo = (archivo: File) => {
  const datos = new FormData();
  datos.append("logo", archivo);
  return api<void>("/perfil/logo", { metodo: "PUT", cuerpo: datos });
};
export const quitarLogo = () => api<void>("/perfil/logo", { metodo: "DELETE" });
