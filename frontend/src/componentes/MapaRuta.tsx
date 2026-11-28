import { useEffect, useRef, useState, type RefObject } from "react";
import type { ParadaPlan } from "../api/tipos";
import { dibujarRuta, encuadrar } from "../lib/dibujarRuta";
import { cargarGoogle } from "../lib/google";
import { Boton } from "./Boton";
import estilos from "./MapaRuta.module.css";

const OPCIONES: google.maps.MapOptions = {
  // shortcut: el map ID de demo no admite estilos propios; crear uno real si hace falta estilo
  mapId: "DEMO_MAP_ID",
  gestureHandling: "cooperative", // en el móvil un dedo hace scroll de la página
  fullscreenControl: false, // la pantalla completa es propia: la de Google no funciona en Safari de iPhone
  streetViewControl: false,
  mapTypeControl: false,
};

type Cargado = { g: typeof google; mapa: google.maps.Map };

export function useMapa(div: RefObject<HTMLDivElement | null>): Cargado | "cargando" | "fallo" {
  const [estado, setEstado] = useState<Cargado | "cargando" | "fallo">("cargando");
  useEffect(() => {
    let vivo = true; // si se desmonta mientras carga, no se crea el mapa
    cargarGoogle()
      .then((g) => {
        if (vivo) setEstado(g && div.current ? { g, mapa: new g.maps.Map(div.current, OPCIONES) } : "fallo");
      })
      .catch(() => { if (vivo) setEstado("fallo"); });
    return () => { vivo = false; };
  }, [div]);
  return estado;
}

function usePantallaCompleta() {
  const [completo, setCompleto] = useState(false);
  useEffect(() => {
    if (!completo) return;
    const alTeclear = (e: KeyboardEvent) => { if (e.key === "Escape") setCompleto(false); };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [completo]);
  return [completo, setCompleto] as const;
}

function MapaInteractivo({ paradas }: { paradas: ParadaPlan[] }) {
  const div = useRef<HTMLDivElement>(null);
  const estado = useMapa(div);
  const [completo, setCompleto] = usePantallaCompleta();
  useEffect(() => (typeof estado === "object" ? dibujarRuta(estado.g, estado.mapa, paradas) : undefined), [estado, paradas]);
  useEffect(() => {
    if (typeof estado !== "object") return;
    // en pantalla completa no hay página que desplazar: un dedo mueve el mapa
    estado.mapa.setOptions({ gestureHandling: completo ? "greedy" : "cooperative" });
    encuadrar(estado.mapa, paradas);
  }, [estado, paradas, completo]);
  if (estado === "fallo") return <p className={estilos.mapa}>Mapa no disponible: no se pudo cargar el mapa</p>;
  return (
    <div role="region" aria-label="Mapa de la ruta" className={`${estilos.mapa}${completo ? ` ${estilos.completo}` : ""}`}>
      <div ref={div} className={estilos.lienzo} />
      {typeof estado === "object" && (
        <Boton variante="secundario" className={estilos.boton} aria-pressed={completo} onClick={() => setCompleto(!completo)}>
          {completo ? "Salir de pantalla completa" : "Pantalla completa"}
        </Boton>
      )}
    </div>
  );
}

/**
 * Mapa de Google interactivo: un marcador por parada (propias ámbar, ajenas verde) y el recorrido en orden.
 * `paradas` debe ser estable entre renders (useMemo si se deriva): un arreglo nuevo redibuja y reencuadra,
 * y el usuario pierde su zoom.
 */
export function MapaRuta({ paradas }: { paradas: ParadaPlan[] }) {
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return <p className={estilos.mapa}>Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY</p>;
  return <MapaInteractivo paradas={paradas} />;
}
