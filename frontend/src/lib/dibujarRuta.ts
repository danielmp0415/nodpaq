import type { ParadaPlan } from "../api/tipos";
import { COLOR_RECORRIDO, detalleParada, estiloParada } from "./mapaRuta";
import { paradaActual } from "./paradaActual";

type Contexto = { g: typeof google; mapa: google.maps.Map; info: google.maps.InfoWindow; actual: number | null };

const punto = ({ lat, lng }: { lat: number; lng: number }) => ({ lat, lng });

/** Detalle como nodos DOM con textContent: una dirección con "<b>" se ve literal, nunca se interpreta. */
function contenidoDetalle(lineas: string[]): HTMLElement {
  const div = document.createElement("div");
  for (const texto of lineas) div.appendChild(document.createElement("p")).textContent = texto;
  return div;
}

function crearMarcador(c: Contexto, p: ParadaPlan, i: number) {
  const e = estiloParada(p, i, c.actual);
  const pin = new c.g.maps.marker.PinElement({
    background: e.color, borderColor: e.color, glyphColor: "#ffffff", glyphText: e.texto, ...(e.actual ? { scale: 1.4 } : {}),
  });
  if (e.hecha) pin.style.opacity = "0.45";
  const marcador = new c.g.maps.marker.AdvancedMarkerElement({
    map: c.mapa, position: punto(p), content: pin, gmpClickable: true, title: `Parada ${e.texto}`, zIndex: e.actual ? 2 : 1,
  });
  marcador.addEventListener("gmp-click", () => {
    c.info.setContent(contenidoDetalle(detalleParada(p, i)));
    c.info.open({ map: c.mapa, anchor: marcador });
  });
  return marcador;
}

/** Encuadra las paradas; con una sola centra con zoom 14 (fitBounds acercaría al máximo). */
export function encuadrar(mapa: google.maps.Map, paradas: { lat: number; lng: number }[]): void {
  if (paradas.length === 1) {
    mapa.setCenter(punto(paradas[0]));
    mapa.setZoom(14);
    return;
  }
  if (paradas.length === 0) return;
  const lats = paradas.map((p) => p.lat);
  const lngs = paradas.map((p) => p.lng);
  mapa.fitBounds({ north: Math.max(...lats), south: Math.min(...lats), east: Math.max(...lngs), west: Math.min(...lngs) });
}

/** Dibuja marcadores, recorrido recto y detalle al tocar (sin encuadrar). Devuelve la función que los quita. */
export function dibujarRuta(g: typeof google, mapa: google.maps.Map, paradas: ParadaPlan[]): () => void {
  const c: Contexto = { g, mapa, info: new g.maps.InfoWindow(), actual: paradaActual(paradas) };
  const marcadores = paradas.map((p, i) => crearMarcador(c, p, i));
  const linea = new g.maps.Polyline({ map: mapa, path: paradas.map(punto), strokeColor: COLOR_RECORRIDO, strokeWeight: 4 });
  return () => {
    for (const m of marcadores) m.map = null;
    linea.setMap(null);
    c.info.close();
  };
}
