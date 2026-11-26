import { AppError } from "../../http/errores.js";
import { planDeRuta, type ParadaPlan, type PlanDeRuta } from "../../ruteo/rutas.consultas.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { obtenerPedidoVisible } from "./pedidos.service.js";

type ParadaVista = Omit<ParadaPlan, "direccion" | "pedidoId"> & { direccion?: string; pedidoId?: number; propia: boolean };

// B, C, D… para las cargas ajenas: nunca se expone qué pedido es.
// ~1 km: suficiente para el mapa, no revela la dirección de otra empresa.
const aprox = (n: number) => Math.round(n * 100) / 100;
const etiquetaAjena = (i: number) => String.fromCharCode(66 + i);

/** Los clientes ven las paradas ajenas con coordenadas aproximadas, sin dirección ni pedido. */
export function enmascararPlan(plan: PlanDeRuta, pedidoId: number, rol: UsuarioSesion["rol"]) {
  const verTodo = rol === "ADMIN_PLATAFORMA";
  const paradas = plan.paradas.map((p): ParadaVista => {
    const propia = p.pedidoId === pedidoId;
    if (propia || verTodo) return { ...p, propia };
    const { orden, tipo, lat, lng, horaEstimada, completadaEn } = p;
    return { orden, tipo, lat: aprox(lat), lng: aprox(lng), horaEstimada, completadaEn, propia };
  });
  let ajenas = 0;
  const cargas = plan.ocupacion.cargas.map(({ pedidoId: id, pesoKg, volumenM3 }) => ({
    etiqueta: id === pedidoId ? "TÚ" : etiquetaAjena(ajenas++), pesoKg, volumenM3,
  }));
  return { ...plan, paradas, ocupacion: { ...plan.ocupacion, cargas } };
}

export async function planDelPedido(u: UsuarioSesion, pedidoId: number) {
  const { rutaId } = await obtenerPedidoVisible(u, pedidoId);
  if (rutaId === null) throw new AppError(404, "El pedido no tiene ruta");
  return enmascararPlan(await planDeRuta(rutaId), pedidoId, u.rol);
}
