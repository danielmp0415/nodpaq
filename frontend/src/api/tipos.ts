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

export type Camion = { placa: string; capacidadVolumenM3: number; capacidadPesoKg: number; costoPorKm: number };
export type NuevoCamion = Camion;

export type RegistroEmpresa = {
  razonSocial: string;
  nombreComercial?: string;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  sucursal: { nombre: string; provincia: string; municipio?: string; direccion: string };
  nombreUsuario: string;
  telefono?: string;
  email: string;
  password: string;
};

export type RegistroTransportista = {
  razonSocial: string;
  rnc: string;
  contacto: string;
  correoEmpresa: string;
  provincia: string;
  direccion: string;
  nombreUsuario: string;
  telefono?: string;
  email: string;
  password: string;
};
