import { api } from "./cliente";
import type { EstadoPedido } from "./tipos";

export type Punto = { lat: number; lng: number };
export type CotizacionPublica = { distanciaKm: number; precioCamion: number; precioEstimado: number; participacion: number };
export type Rastreo = {
  id: number; estado: EstadoPedido; origen: string; destino: string; fechaRecogida: string; creadoEn: string;
  horaRecogidaEstimada: string | null; ventanaRecogida: { inicio: string; fin: string } | null; recogidoEn: string | null; entregadoEn: string | null;
};

// Sin sesión (landing): un 401 aquí no significa que la sesión venció.
export const cotizarPublico = (cuerpo: { origen: Punto; destino: Punto; pesoKg: number }) =>
  api<CotizacionPublica>("/publico/cotizacion", { metodo: "POST", cuerpo, ignorar401: true });

export const rastrearPedido = (cuerpo: { codigo: string; correo: string }) =>
  api<Rastreo>("/publico/rastreo", { metodo: "POST", cuerpo, ignorar401: true });
