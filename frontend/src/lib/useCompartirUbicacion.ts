import { useEffect, useState } from "react";
import { enviarPosicion } from "../api/seguimiento";

export const INTERVALO_UBICACION_MS = 10_000;
export type EstadoUbicacion = "esperando" | "compartiendo" | "sin-permiso" | "sin-senal";

type Coordenadas = { lat: number; lng: number };

/** Pantalla encendida mientras la app está abierta: el navegador suelta el bloqueo al ocultarse y se vuelve a pedir. */
function useMantenerPantalla(activa: boolean): void {
  useEffect(() => {
    if (!activa || !("wakeLock" in navigator)) return;
    let bloqueo: WakeLockSentinel | null = null;
    const pedir = () => {
      if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((b) => { bloqueo = b; }, () => undefined);
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      document.removeEventListener("visibilitychange", pedir);
      void bloqueo?.release().catch(() => undefined);
    };
  }, [activa]);
}

/**
 * Mientras la ruta está en curso y la app abierta, envía cada 10 s la última ubicación del teléfono.
 * Sin permiso o sin señal solo cambia el aviso: la entrega nunca se bloquea, y no se encola (solo vale la última).
 */
export function useCompartirUbicacion(rutaId: number, activa: boolean): EstadoUbicacion | null {
  const [estado, setEstado] = useState<EstadoUbicacion>("esperando");
  const conGps = "geolocation" in navigator;
  useMantenerPantalla(activa);
  useEffect(() => {
    if (!activa || !conGps) return;
    const gps = navigator.geolocation;
    let ultima: Coordenadas | null = null;
    const vigilancia = gps.watchPosition(
      ({ coords }) => { ultima = { lat: coords.latitude, lng: coords.longitude }; },
      (e) => { if (e.code === e.PERMISSION_DENIED) setEstado("sin-permiso"); },
      { enableHighAccuracy: true },
    );
    const intervalo = setInterval(() => {
      if (ultima) enviarPosicion(rutaId, ultima).then(() => setEstado("compartiendo"), () => setEstado("sin-senal"));
    }, INTERVALO_UBICACION_MS);
    return () => {
      gps.clearWatch(vigilancia);
      clearInterval(intervalo);
    };
  }, [rutaId, activa, conGps]);
  if (!activa) return null;
  return conGps ? estado : "sin-permiso";
}
