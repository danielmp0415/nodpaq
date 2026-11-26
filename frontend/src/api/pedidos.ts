import { api } from "./cliente";
import type { Evaluacion, FacturaDTO, NuevoPedido, PedidoDTO, PlanRuta } from "./tipos";

export const crearPedido = (p: NuevoPedido) =>
  api<{ pedido: PedidoDTO; evaluacion: Evaluacion }>("/pedidos", { metodo: "POST", cuerpo: p });

export const listarPedidos = () => api<PedidoDTO[]>("/pedidos");
export const obtenerPedido = (id: number) => api<PedidoDTO>(`/pedidos/${id}`);
export const obtenerRuta = (id: number) => api<PlanRuta>(`/pedidos/${id}/ruta`);
export const obtenerFactura = (id: number) => api<FacturaDTO>(`/pedidos/${id}/factura`);
