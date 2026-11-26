import { api } from "./cliente";
import type { PanelEmpresaDTO } from "./tipos";

export const obtenerPanelEmpresa = () => api<PanelEmpresaDTO>("/panel/empresa");
