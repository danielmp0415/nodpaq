import { api } from "./cliente";
import type { TarjetaPago } from "./tipos";

export type NuevaTarjeta = { numero: string; mes: number; anio: number; cvv: string; titular: string };

export const listarTarjetas = () => api<TarjetaPago[]>("/tarjetas");

export const registrarTarjeta = (t: NuevaTarjeta) => api<TarjetaPago>("/tarjetas", { metodo: "POST", cuerpo: t });

export const predeterminarTarjeta = (id: number) => api<TarjetaPago[]>(`/tarjetas/${id}/predeterminada`, { metodo: "PATCH" });

export const eliminarTarjeta = (id: number) => api<TarjetaPago[]>(`/tarjetas/${id}`, { metodo: "DELETE" });

const MARCAS: Record<string, string> = { VISA: "Visa", MASTERCARD: "Mastercard", AMEX: "American Express" };
export const nombreTarjeta = (t: Pick<TarjetaPago, "marca" | "ultimos4">) => `${MARCAS[t.marca] ?? t.marca} •••• ${t.ultimos4}`;
