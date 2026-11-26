import { api } from "./cliente";
import type { Sucursal } from "./tipos";

export const listarSucursales = () => api<Sucursal[]>("/sucursales");
