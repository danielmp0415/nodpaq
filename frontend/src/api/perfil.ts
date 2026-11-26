import { api } from "./cliente";
import type { PerfilDTO } from "./tipos";

export const obtenerPerfil = () => api<PerfilDTO>("/perfil");
