import { api } from "./cliente";
import type { PerfilDTO } from "./tipos";

type CambiosOrganizacion = { contacto?: string; correo?: string; provincia?: string; direccion?: string };
export type CambiosPerfil = { nombre?: string; telefono?: string; organizacion?: CambiosOrganizacion };

export const obtenerPerfil = () => api<PerfilDTO>("/perfil");

export const actualizarPerfil = (c: CambiosPerfil) => api<PerfilDTO>("/perfil", { metodo: "PATCH", cuerpo: c });

// 401 = contraseña actual errónea, no sesión vencida. El backend invalida el token viejo y devuelve uno nuevo.
export async function cambiarPassword(actual: string, nueva: string): Promise<void> {
  const { token } = await api<{ token: string }>("/perfil/password", { metodo: "PATCH", cuerpo: { actual, nueva }, ignorar401: true });
  localStorage.setItem("token", token);
}

export const cambiarDosPasos = (activo: boolean, password: string) =>
  api<void>("/perfil/dos-pasos", { metodo: "PATCH", cuerpo: { activo, password }, ignorar401: true });

// Pide la contraseña: 401 aquí es contraseña errónea, no sesión vencida.
export type NuevaCuenta = { banco: string; tipo: string; numero: string; titular: string; password: string };
export const guardarCuentaBancaria = (c: NuevaCuenta) =>
  api<PerfilDTO>("/perfil/cuenta-bancaria", { metodo: "PUT", cuerpo: c, ignorar401: true });
