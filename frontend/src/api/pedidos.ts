import { api } from "./cliente";
import type { Cotizacion, Evaluacion, FacturaDTO, NuevoPedido, PedidoDTO, PlanRuta } from "./tipos";

export const cotizarPedido = (p: Omit<NuevoPedido, "destinatario">) => api<Cotizacion>("/pedidos/cotizacion", { metodo: "POST", cuerpo: p });

export const crearPedido = (p: NuevoPedido) =>
  api<{ pedido: PedidoDTO; evaluacion: Evaluacion }>("/pedidos", { metodo: "POST", cuerpo: p });

export const listarPedidos = (sucursalId?: number) =>
  api<PedidoDTO[]>(sucursalId ? `/pedidos?sucursalId=${sucursalId}` : "/pedidos");
/** RF-02.10: lo que no viene se conserva. */
export const cotizarEdicion = (id: number, cambios: Partial<NuevoPedido>) =>
  api<Cotizacion>(`/pedidos/${id}/cotizacion-edicion`, { metodo: "POST", cuerpo: cambios });
export const editarPedido = (id: number, cambios: Partial<NuevoPedido>) =>
  api<{ pedido: PedidoDTO }>(`/pedidos/${id}`, { metodo: "PATCH", cuerpo: cambios });
export const obtenerPedido = (id: number) => api<PedidoDTO>(`/pedidos/${id}`);
export const obtenerRuta = (id: number) => api<PlanRuta>(`/pedidos/${id}/ruta`);
export const cancelarPedido = (id: number) =>
  api<{ pedido: PedidoDTO; cargo: { porcentaje: number; monto: number } }>(`/pedidos/${id}/cancelar`, { metodo: "POST" });
export const descargarFactura = (id: number) => api<Blob>(`/pedidos/${id}/factura.pdf`, { blob: true });
export const obtenerFactura = (id: number) => api<FacturaDTO>(`/pedidos/${id}/factura`);
export const pagarFactura = (id: number, simularFallo: boolean) =>
  api<FacturaDTO>(`/pedidos/${id}/factura/pagar`, { metodo: "POST", cuerpo: { simularFallo } });
export const obtenerFotoEntrega = (id: number) => api<Blob>(`/pedidos/${id}/foto-entrega`, { blob: true });
export const obtenerFotoRecogida = (id: number) => api<Blob>(`/pedidos/${id}/foto-recogida`, { blob: true });
export const obtenerFotoIntento = (id: number) => api<Blob>(`/pedidos/${id}/foto-intento`, { blob: true });
