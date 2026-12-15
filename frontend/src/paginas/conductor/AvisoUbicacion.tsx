import { useCompartirUbicacion, type EstadoUbicacion } from "../../lib/useCompartirUbicacion";
import estilos from "./RutaDeHoy.module.css";

const TEXTOS: Record<EstadoUbicacion, string> = {
  esperando: "Compartirás tu ubicación con los clientes de esta ruta mientras tengas la app abierta",
  compartiendo: "Estás compartiendo tu ubicación con los clientes de esta ruta mientras tengas la app abierta",
  "sin-permiso": "No se comparte tu ubicación: el navegador no tiene permiso. Puedes seguir con la ruta normal",
  "sin-senal": "Sin señal: tu ubicación se enviará cuando vuelva. Puedes seguir con la ruta normal",
};

/** RF-07.5: con la ruta en curso comparte la ubicación y lo dice en pantalla; fuera de ella no envía nada. */
export function AvisoUbicacion({ rutaId, enCurso }: { rutaId: number; enCurso: boolean }) {
  const estado = useCompartirUbicacion(rutaId, enCurso);
  return estado && <p role="status" className={estilos.aviso}>{TEXTOS[estado]}</p>;
}
