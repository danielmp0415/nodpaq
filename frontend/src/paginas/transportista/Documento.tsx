import type { EstadoDocumento } from "../../api/tipos";
import { Insignia, type Tono } from "../../componentes/Insignia";
import { fechaLarga } from "../../lib/formato";

const INSIGNIAS: Partial<Record<EstadoDocumento, { tono: Tono; texto: string }>> = {
  VENCIDO: { tono: "peligro", texto: "VENCIDO" },
  POR_VENCER: { tono: "secundario", texto: "VENCE PRONTO" },
  SIN_FECHA: { tono: "neutro", texto: "FALTA LA FECHA" },
};

/** RF-05.9: hasta cuándo vale la licencia o el seguro; la insignia solo sale si hay que hacer algo. */
export function Documento({ vence, estado }: { vence: string | null; estado: EstadoDocumento }) {
  const insignia = INSIGNIAS[estado];
  return <>{vence && fechaLarga(vence)}{vence && insignia && " "}{insignia && <Insignia {...insignia} />}</>;
}
