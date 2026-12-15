import { useEffect, useRef, useState, type RefObject } from "react";
import type { ParadaPlan } from "../api/tipos";
import { dibujarRuta, encuadrar } from "../lib/dibujarRuta";
import { cargarGoogle } from "../lib/google";
import { Boton } from "./Boton";
import estilos from "./MapaRuta.module.css";

const COLOR_CAMION = "#1f2933";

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

type Punto = { lat: number; lng: number };
type PropsMapa = { paradas: ParadaPlan[]; camion?: Punto | null };

/** Marcador del camión en su última ubicación conocida; se mueve sin redibujar la ruta. */
function useMarcadorCamion(estado: Cargado | "cargando" | "fallo", camion: Punto | null | undefined) {
  useEffect(() => {
    if (typeof estado !== "object" || !camion) return;
    const pin = new estado.g.maps.marker.PinElement({ background: COLOR_CAMION, borderColor: COLOR_CAMION, glyphColor: "#ffffff", glyphText: "🚚", scale: 1.2 });
    const marcador = new estado.g.maps.marker.AdvancedMarkerElement({
      map: estado.mapa, position: { lat: camion.lat, lng: camion.lng }, content: pin, title: "Camión: última ubicación conocida", zIndex: 3,
    });
    return () => { marcador.map = null; };
  }, [estado, camion]);
}

function MapaInteractivo({ paradas, camion }: PropsMapa) {
  const div = useRef<HTMLDivElement>(null);
  const estado = useMapa(div);
  const [completo, setCompleto] = usePantallaCompleta();
  useMarcadorCamion(estado, camion);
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
 * Mapa de Google interactivo: un marcador por parada (propias ámbar, ajenas verde), el recorrido en orden
 * y, si se pasa `camion`, su última ubicación conocida.
 * `paradas` debe ser estable entre renders (useMemo si se deriva): un arreglo nuevo redibuja y reencuadra,
 * y el usuario pierde su zoom.
 */
export function MapaRuta({ paradas, camion }: PropsMapa) {
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return <p className={estilos.mapa}>Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY</p>;
  return <MapaInteractivo paradas={paradas} camion={camion} />;
}
