import { Info } from "lucide-react";
import { moneda } from "../lib/formato";
import { Insignia } from "./Insignia";
import estilos from "./Precio.module.css";

export const TEXTO_ESTIMADO =
  "Precio estimado: se recalcula cuando otros pedidos entran o salen de la ruta y nunca supera el envío individual. Queda final al cerrar la ruta.";
export const TEXTO_FINAL = "Precio final: la ruta ya cerró y este es el monto de tu factura.";
export const TEXTO_CANCELADO = "Pedido cancelado: si hubo cargo por cancelar, está en el recibo.";

/** Mientras la ruta está abierta (pedido ASIGNADO o PENDIENTE) el precio todavía puede cambiar. */
export const precioFinal = (estado: string): boolean => estado !== "ASIGNADO" && estado !== "PENDIENTE";
export const textoPrecio = (estado: string): string =>
  estado === "CANCELADO" ? TEXTO_CANCELADO : precioFinal(estado) ? TEXTO_FINAL : TEXTO_ESTIMADO;
export const insigniaPrecio = (estado: string): string => (estado === "CANCELADO" ? "SIN EFECTO" : precioFinal(estado) ? "FINAL" : "ESTIMADO");

export function Precio({ precio, estado }: { precio: number; estado: string }) {
  const texto = textoPrecio(estado);
  return (
    <span className={estilos.precio}>
      {moneda(precio)}
      <Insignia tono="secundario" texto={insigniaPrecio(estado)} />
      <span className={estilos.info} title={texto}><Info size={16} strokeWidth={1.5} aria-label={texto} role="img" /></span>
    </span>
  );
}
