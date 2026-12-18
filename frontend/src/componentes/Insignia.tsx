import { aFechaLocal } from "../lib/formato";
import estilos from "./Insignia.module.css";

export type Tono = "primario" | "secundario" | "neutro" | "exito" | "peligro";
type Estado = { tono: Tono; texto: string };

export function Insignia({ tono, texto }: Estado) {
  return <span className={`${estilos.insignia} ${estilos[tono]}`}>{texto}</span>;
}

const INVITACION: Estado = { tono: "secundario", texto: "INVITACIÓN ENVIADA" };
/** `estado` del backend si viene: un INVITADO aún no eligió su contraseña. */
export const estadoUsuario = (activo: boolean, estado?: string): Estado => {
  if (estado === "INVITADO") return INVITACION;
  return activo ? { tono: "exito", texto: "ACTIVO" } : { tono: "neutro", texto: "INACTIVO" };
};

export const estadoSucursal = (estado: string): Estado => (estado === "INACTIVA" ? { tono: "neutro", texto: "INACTIVA" } : { tono: "exito", texto: "ACTIVA" });

const PEDIDOS: Record<string, Estado> = {
  ASIGNADO: { tono: "primario", texto: "ASIGNADO A RUTA" },
  PROGRAMADO: { tono: "primario", texto: "PROGRAMADO" },
  EN_TRANSITO: { tono: "secundario", texto: "EN TRÁNSITO" },
  ENTREGADO: { tono: "exito", texto: "ENTREGADO" },
  EN_DEVOLUCION: { tono: "peligro", texto: "EN DEVOLUCIÓN" },
  DEVUELTO: { tono: "neutro", texto: "DEVUELTO" },
  CANCELADO: { tono: "neutro", texto: "CANCELADO" },
};
export const estadoPedido = (e: string): Estado => PEDIDOS[e] ?? { tono: "neutro", texto: e };

const RUTAS: Record<string, Estado> = {
  EN_CONSOLIDACION: { tono: "neutro", texto: "EN CONSOLIDACIÓN" },
  PROGRAMADA: { tono: "primario", texto: "PROGRAMADA" },
  EN_CURSO: { tono: "secundario", texto: "EN CURSO" },
  COMPLETADA: { tono: "exito", texto: "COMPLETADA" },
};

function esManana(fecha: string): boolean {
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  return aFechaLocal(fecha).toDateString() === manana.toDateString();
}

type RutaEstado = { estadoOperativo: string; fechaRecogida: string; incidenciaAbierta?: boolean; atrasada?: boolean };
export function estadoRuta(r: RutaEstado): Estado {
  if (r.incidenciaAbierta) return { tono: "peligro", texto: "INCIDENCIA" };
  if (r.atrasada) return { tono: "peligro", texto: "ATRASADA" };
  if (r.estadoOperativo === "PROGRAMADA" && esManana(r.fechaRecogida)) return { tono: "secundario", texto: "MAÑANA" };
  return RUTAS[r.estadoOperativo] ?? { tono: "neutro", texto: r.estadoOperativo };
}

/** `fallida`: entrega que no se pudo hacer (la carga vuelve al origen). */
export function estadoParada(p: { hecha: boolean; porEnviar?: boolean; fallida?: boolean }, esLaSiguiente: boolean): Estado {
  if (p.porEnviar) return { tono: "primario", texto: "POR ENVIAR" }; // confirmada sin señal, aún no llega al servidor
  if (p.hecha && p.fallida) return { tono: "peligro", texto: "NO ENTREGADA" };
  if (p.hecha) return { tono: "exito", texto: "HECHA" };
  return esLaSiguiente ? { tono: "secundario", texto: "AHORA" } : { tono: "neutro", texto: "PENDIENTE" };
}
