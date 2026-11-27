import { useEffect, useRef, useState, type RefObject } from "react";
import type { ParadaPlan } from "../api/tipos";
import { dibujarRuta } from "../lib/dibujarRuta";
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

function useMapa(div: RefObject<HTMLDivElement | null>): Cargado | "cargando" | "fallo" {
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

function useEscape(activo: boolean, salir: () => void) {
  useEffect(() => {
    if (!activo) return;
    const alTeclear = (e: KeyboardEvent) => { if (e.key === "Escape") salir(); };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [activo, salir]);
}

function MapaInteractivo({ paradas }: { paradas: ParadaPlan[] }) {
  const div = useRef<HTMLDivElement>(null);
  const estado = useMapa(div);
  const [completo, setCompleto] = useState(false);
  useEscape(completo, () => setCompleto(false));
  // Se compara por contenido: las páginas crean un arreglo nuevo en cada render y redibujar perdería el zoom del usuario.
  const clave = JSON.stringify(paradas);
  // `completo` también redibuja: así se vuelve a encuadrar al cambiar de tamaño.
  useEffect(() => {
    if (typeof estado !== "object") return;
    // en pantalla completa no hay página que desplazar: un dedo mueve el mapa
    estado.mapa.setOptions({ gestureHandling: completo ? "greedy" : "cooperative" });
    return dibujarRuta(estado.g, estado.mapa, JSON.parse(clave) as ParadaPlan[]);
  }, [estado, clave, completo]);
  if (estado === "fallo") return <p className={estilos.mapa}>Mapa no disponible: no se pudo cargar el mapa</p>;
  return (
    <div role="region" aria-label="Mapa de la ruta" className={`${estilos.marco}${completo ? ` ${estilos.completo}` : ""}`}>
      <div ref={div} className={estilos.lienzo} />
      {typeof estado === "object" && (
        <Boton variante="secundario" className={estilos.boton} aria-pressed={completo} onClick={() => setCompleto(!completo)}>
          {completo ? "Salir de pantalla completa" : "Pantalla completa"}
        </Boton>
      )}
    </div>
  );
}

/** Mapa de Google interactivo: un marcador por parada (propias ámbar, ajenas verde) y el recorrido en orden. */
export function MapaRuta({ paradas }: { paradas: ParadaPlan[] }) {
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return <p className={estilos.mapa}>Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY</p>;
  return <MapaInteractivo paradas={paradas} />;
}
