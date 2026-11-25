export type Rol = "ADMIN_PLATAFORMA" | "ADMIN_CLIENTE" | "CLIENTE" | "ADMIN_TRANSPORTISTA" | "CONDUCTOR";

const ROLES: Record<string, Rol> = {
  Administrador: "ADMIN_PLATAFORMA",
  "Cliente Administrador": "ADMIN_CLIENTE",
  "Cliente Operador": "CLIENTE",
  "Transportista Admin": "ADMIN_TRANSPORTISTA",
  Conductor: "CONDUCTOR",
};

export function rolDeTipo(nombre: string): Rol {
  const rol = Object.hasOwn(ROLES, nombre) ? ROLES[nombre] : undefined;
  if (!rol) throw new Error(`Tipo de usuario desconocido: ${nombre}`);
  return rol;
}
