export type Rol = "ADMIN_PLATAFORMA" | "ADMIN_TRANSPORTISTA" | "CONDUCTOR" | "ADMIN_CLIENTE" | "CLIENTE";

type Organizacion = {
  tipo: "EMPRESA" | "TRANSPORTISTA";
  id: number;
  nombre: string;
  rnc: string;
  contacto: string | null;
  correo: string | null;
  provincia?: string | null;
  direccion?: string | null;
  estado: string;
};

export type PerfilDTO = {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  rol: Rol;
  dosPasosActivo: boolean;
  organizacion: Organizacion | null;
  sucursal: { id: number; nombre: string } | null;
  conductor: { cedula: string; licencia: string } | null;
};
