import type { Pestana } from "./GraficoMensual";
import { GraficoPedidos } from "./GraficoPedidos";
import { Variacion } from "./Variacion";

export const AMARILLO = "var(--color-secondary-500)";
export const NEUTRO = "var(--color-neutral-600)";

type DatosPedidos = { pedidosPorEstado: { estado: string; n: number }[]; pedidosActivos: number; serie: { mes: string; pedidos: number }[] };

// Pestaña "Pedidos" común a los paneles: barras por mes y la dona del mes elegido al lado.
export const pestanaPedidos = (p: DatosPedidos, mes: string): Pestana => ({
  id: "pedidos", texto: "Pedidos", series: [{ clave: "pedidos", nombre: "Pedidos", color: AMARILLO }], formato: String,
  lateral: <><GraficoPedidos porEstado={p.pedidosPorEstado} activos={p.pedidosActivos} mes={mes} /><Variacion serie={p.serie} clave="pedidos" mes={mes} prefijo="Pedidos: " /></>,
});

export const pestanaRutas: Pestana = { id: "rutas", texto: "Rutas", series: [{ clave: "rutas", nombre: "Rutas", color: AMARILLO }], formato: String };
