import { api } from "./cliente";
import type { PanelEmpresaDTO } from "./tipos";

export const obtenerPanelEmpresa = (mes: string) => api<PanelEmpresaDTO>(`/panel/empresa?mes=${mes}`);
