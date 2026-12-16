import type { Pestana } from "./GraficoMensual";
import { GraficoPedidos } from "./GraficoPedidos";

export const AMARILLO = "var(--color-secondary-500)";
export const NEUTRO = "var(--color-neutral-600)";

type DatosPedidos = { pedidosPorEstado: { estado: string; n: number }[]; pedidosActivos: number };

// Pestaña "Pedidos" común a los paneles: barras por mes y la dona del mes elegido al lado.
export const pestanaPedidos = (p: DatosPedidos, mes: string): Pestana => ({
  id: "pedidos", texto: "Pedidos", series: [{ clave: "pedidos", nombre: "Pedidos", color: AMARILLO }], formato: String,
  lateral: <GraficoPedidos porEstado={p.pedidosPorEstado} activos={p.pedidosActivos} mes={mes} />,
});
