import { api } from "./cliente";
import type { Camion, NuevoCamion } from "./tipos";

export const listarCamiones = () => api<Camion[]>("/camiones");

export const crearCamion = (c: NuevoCamion) => api<Camion>("/camiones", { metodo: "POST", cuerpo: c });

export const editarCamion = (placa: string, c: Partial<Omit<NuevoCamion, "placa">>) =>
  api<Camion>(`/camiones/${encodeURIComponent(placa)}`, { metodo: "PATCH", cuerpo: c });
