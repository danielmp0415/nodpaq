import { Info } from "lucide-react";
import { moneda } from "../lib/formato";
import { Insignia } from "./Insignia";
import estilos from "./PrecioFijo.module.css";

export const TEXTO_FIJO = "Precio fijo: se calculó al asignar tu pedido a la ruta y no cambia aunque se sumen más pedidos.";

export function PrecioFijo({ precio }: { precio: number }) {
  return (
    <span className={estilos.precio}>
      {moneda(precio)}
      <Insignia tono="secundario" texto="FIJO" />
      <span className={estilos.info} title={TEXTO_FIJO}><Info size={16} strokeWidth={1.5} aria-label={TEXTO_FIJO} role="img" /></span>
    </span>
  );
}
